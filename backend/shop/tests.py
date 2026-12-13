from unittest.mock import patch
from django.test import TestCase, Client
from django.core import mail
from .models import Product, Variant, Store, Order
from .views import settle


@patch("shop.views.demo", True)
class ShopTests(TestCase):
    def setUp(self):
        self.p = Product.objects.create(
            name="Test", photo="products/item.jpg", price=500, collection="Casual"
        )
        self.v = Variant.objects.create(product=self.p, size="S", stock=1)
        self.payload = dict(
            address=dict(
                email="test@example.com",
                name="Guest",
                phone="9999999999",
                street="Sample",
                city="City",
                state="State",
                pin="123456",
            ),
            total=500,
            items=[dict(variant=self.v.id, qty=1)],
        )

    def checkout(self):
        return self.client.post(
            "/api/checkout/", self.payload, content_type="application/json"
        )

    def test_price(self):
        self.payload["total"] = 1
        self.assertEqual(self.checkout().status_code, 400)
        self.v.refresh_from_db()
        self.assertEqual(self.v.stock, 1)

    def test_coming_soon(self):
        Store.objects.create(coming_soon=True)
        self.assertEqual(self.checkout().status_code, 400)
        self.assertEqual(
            self.client.get("/api/catalog/").json()["products"][0]["price"], 0
        )

    def test_stock_email_and_replay(self):
        with self.captureOnCommitCallbacks(execute=True):
            self.assertEqual(self.checkout().status_code, 200)
            self.assertEqual(self.checkout().status_code, 400)
            order = Order.objects.get()
            settle(
                dict(
                    id=order.payment,
                    order_id=order.provider,
                    amount=50000,
                    currency="INR",
                    status="captured",
                )
            )
        self.assertEqual(len(mail.outbox), 1)

    def test_csrf_and_webhook(self):
        self.assertEqual(
            Client(enforce_csrf_checks=True)
            .post("/api/checkout/", self.payload, content_type="application/json")
            .status_code,
            403,
        )
        self.assertEqual(
            self.client.post(
                "/api/webhook/", {}, content_type="application/json"
            ).status_code,
            403,
        )
        self.assertEqual(
            self.client.post(
                "/api/verify/",
                dict(
                    razorpay_payment_id="fake",
                    razorpay_order_id="fake",
                    razorpay_signature="fake",
                ),
                content_type="application/json",
            ).status_code,
            400,
        )

    def test_account(self):
        client = Client(enforce_csrf_checks=True)

        def post(action, body):
            token = client.get("/api/profile/").json()["csrf"]
            response = client.post(
                "/api/" + action + "/",
                body,
                content_type="application/json",
                HTTP_X_CSRFTOKEN=token,
            )
            self.assertEqual(response.status_code, 200, response.content)
            return response.json()

        credentials = {
            "email": "shopper@example.com",
            "password": "Test-Fixture-63994!",
        }
        post("register", credentials)
        post("address", {"address": self.payload["address"]})
        post("checkout", self.payload)
        self.assertFalse(post("logout", {})["profile"])
        profile = post("login", credentials)["profile"]
        self.assertEqual(profile["addresses"], [self.payload["address"]])
        self.assertEqual(profile["orders"][0]["status"], "Confirmed")

    def test_admin_only_catalog(self):
        self.p.photo = ""
        self.p.save()
        data = self.client.get("/api/catalog/").json()
        self.assertEqual(data["products"], [])
        self.assertFalse(any(data["covers"].values()))
        self.assertIsNone(data["intro"])
        self.assertEqual(self.checkout().status_code, 400)
        self.p.photo = "products/new.jpg"
        self.p.price = 870
        self.p.save()
        data = self.client.get("/api/catalog/").json()
        self.assertEqual(data["covers"]["Casual"], "/media/products/new.jpg")
        self.assertEqual(data["products"][0]["price"], 870)
        Store.objects.create(casual_cover="store/cover.jpg", intro_video="store/a.mp4")
        data = self.client.get("/api/catalog/").json()
        self.assertEqual(data["covers"]["Casual"], "/media/store/cover.jpg")
        self.assertEqual(data["intro"], "/media/store/a.mp4")
