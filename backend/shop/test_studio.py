from io import BytesIO
from django.test import TestCase, Client
from django.contrib.auth.models import User
from django.core.files.uploadedfile import SimpleUploadedFile
from openpyxl import load_workbook
from unittest.mock import patch
from .models import Variant, Product, Order, Movement, Coupon


class StudioTests(TestCase):
    def setUp(self):
        self.owner = User.objects.create_superuser("owner")
        self.client.force_login(self.owner)
        self.p = Product.objects.create(
            name="Shirt",
            photo="products/shirt.jpg",
            collection="Casual",
            price=1000,
            cost=300,
        )
        self.v = Variant.objects.create(product=self.p, sku="SH-S", size="S", stock=8)

    def post(self, action, **data):
        return self.client.post(
            "/api/studio/" + action + "/", data, content_type="application/json"
        )

    def test_access(self):
        self.assertEqual(Client().get("/api/studio/dashboard/").status_code, 403)
        customer = User.objects.create_user("shopper")
        self.assertEqual(
            self.post(
                "staff",
                email="worker@example.com",
                password="Test-Only!7392045",
                rights=["inventory"],
            ).status_code,
            200,
        )
        self.client.force_login(User.objects.get(username="worker@example.com"))
        res = self.client.get("/api/studio/dashboard/").json()
        self.assertNotIn("orders", res)
        self.assertNotIn("staff", res)
        self.assertEqual(self.post("store", coming_soon=True).status_code, 403)
        self.client.force_login(customer)
        self.assertEqual(
            self.post(
                "stock", id=self.v.pk, expected=8, delta=2, reason="Test"
            ).status_code,
            403,
        )

    def test_stock(self):
        for status in [200, 400]:
            self.assertEqual(
                self.post(
                    "stock", id=self.v.pk, expected=8, delta=2, reason="Delivery"
                ).status_code,
                status,
            )
        self.assertEqual(Movement.objects.get().balance, 10)
        self.assertEqual(
            self.post(
                "stock", id=self.v.pk, expected=10, delta=-11, reason="Loss"
            ).status_code,
            400,
        )

    def test_excel(self):
        f = self.client.get("/api/studio/export/")
        book = load_workbook(BytesIO(f.content))
        book.active["F2"] = 3
        out = BytesIO()
        book.save(out)
        for status in [200, 400]:
            res = self.client.post(
                "/api/studio/import/",
                {"file": SimpleUploadedFile("test.xlsx", out.getvalue())},
            )
            self.assertEqual(res.status_code, status, res.content)
        self.v.refresh_from_db()
        self.assertEqual(self.v.stock, 11)

    @patch("shop.views.demo", True)
    def test_discount_and_restock(self):
        self.assertEqual(
            self.post(
                "coupon", code="SAVE", minimum=0, active=True, percent=10, expires=None
            ).status_code,
            200,
        )
        address = dict(
            name="Shopper",
            email="test@example.com",
            phone="9999999999",
            city="Goa",
            state="Goa",
            street="Lane",
            pin="403001",
        )
        result = self.client.post(
            "/api/checkout/",
            dict(
                address=address,
                items=[dict(variant=self.v.pk, qty=2)],
                code="SAVE",
                total=1800,
            ),
            content_type="application/json",
        )
        self.assertEqual(result.status_code, 200, result.content)
        order = Order.objects.get()
        self.assertEqual(order.goods_cost, 600)
        self.assertEqual(order.discount, 200)
        for _ in range(2):
            self.assertEqual(
                self.post("order", id=str(order.pk), status="Cancelled").status_code,
                200,
            )
        self.v.refresh_from_db()
        self.assertEqual(self.v.stock, 8)
        self.assertEqual(Movement.objects.count(), 2)
