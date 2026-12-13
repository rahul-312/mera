import re
from zipfile import ZipFile
from openpyxl import Workbook, load_workbook
from django.contrib.auth import get_user_model, authenticate, login, logout
from django.contrib.auth.models import Permission
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError, ObjectDoesNotExist
from django.core.validators import validate_email, URLValidator
from django.db import transaction, IntegrityError
from django.http import HttpResponse
from django.middleware.csrf import get_token
from django.views.decorators.csrf import csrf_protect
from django.views.decorators.cache import never_cache
from rest_framework import serializers
from rest_framework.decorators import api_view
from rest_framework.response import Response
from .models import Product, Variant, Photo, Movement, Order, Coupon, Store, Subscriber
from .views import release_expired, require, demo
from .inventory import adjust, restore

User = get_user_model()
areas = ["inventory", "sales", "marketing"]
actions = {
    "threshold": "inventory",
    "product": "inventory",
    "size": "inventory",
    "stock": "inventory",
    "import": "inventory",
    "export": "inventory",
    "order": "sales",
    "coupon": "marketing",
    "store": "marketing",
    "staff": "owner",
}


def rights(user):
    if not user.is_staff:
        return []
    return (
        ["owner", *areas]
        if user.is_superuser
        else [a for a in areas if user.has_perm("shop.manage_" + a)]
    )


class ProductForm(serializers.ModelSerializer):
    class Meta:
        model = Product
        fields = [
            "name",
            "collection",
            "material",
            "color",
            "description",
            "price",
            "cost",
            "photo",
            "published",
        ]


class Appearance(serializers.ModelSerializer):
    class Meta:
        model = Store
        fields = [
            "workwear_cover",
            "casual_cover",
            "intro_video",
            "coming_soon",
            "low_stock",
            "headline",
            "emphasis",
            "tagline",
            "story",
        ]


class Offer(serializers.ModelSerializer):
    percent = serializers.IntegerField(min_value=1, max_value=99)
    code = serializers.RegexField(r"^[A-Z0-9_-]{1,32}$")

    class Meta:
        model = Coupon
        fields = ["id", "code", "percent", "minimum", "expires", "active"]


def dashboard(request, allowed):
    store = Store.objects.first() or Store()
    data = dict(
        user=request.user.username,
        rights=allowed,
        demo=demo,
        csrf=get_token(request),
        threshold=store.low_stock,
    )
    if "inventory" in allowed:
        data["products"] = [
            dict(
                ProductForm(p).data,
                id=p.pk,
                gallery=[dict(id=i.id, url=i.image.url) for i in p.gallery.all()],
            )
            for p in Product.objects.prefetch_related("gallery").order_by("-id")
        ]
        data["variants"] = Variant.objects.order_by("id").values(
            "id",
            "product_id",
            "sku",
            "size",
            "stock",
            "product__name",
            "product__color",
        )
        data["history"] = Movement.objects.order_by("-created").values(
            "variant__sku",
            "variant__product__name",
            "delta",
            "balance",
            "reason",
            "actor",
            "created",
        )[:500]
    if "sales" in allowed:
        data["orders"] = [
            dict(
                number=str(o),
                id=o.id,
                created=o.created,
                status=o.status,
                items=o.items,
                address=o.address,
                payment=o.payment,
                provider=o.provider,
                total=o.total,
                discount=o.discount,
                coupon=o.coupon,
                tracking=o.tracking,
                cost=o.goods_cost,
                refunded=o.refunded,
                test=bool(o.provider and o.provider.startswith("demo_")),
            )
            for o in Order.objects.order_by("-created")
        ]
        data["customers"] = list(
            User.objects.filter(is_staff=False).values_list("email", flat=True)
        )
    if "marketing" in allowed:
        data["store"] = Appearance(store).data
        data["coupons"] = Offer(Coupon.objects.order_by("-id"), many=True).data
        data["subscribers"] = Subscriber.objects.values("product__name", "email")
    if "owner" in allowed:
        data["staff"] = [
            dict(id=u.pk, name=u.username, active=u.is_active, rights=rights(u))
            for u in User.objects.filter(is_staff=True)
        ]
    return Response(data)


columns = ["SKU", "Product", "Colour", "Size", "Available", "Change"]


def export():
    book = Workbook()
    sheet = book.active
    sheet.title = "Inventory"
    sheet.append(columns)
    for v in Variant.objects.select_related("product").order_by("pk"):
        sheet.append([v.sku, v.product.name, v.product.color, v.size, v.stock, 0])
        for cell in sheet[sheet.max_row][:4]:
            cell.data_type = "s"
    for col in "ABCDEF":
        sheet.column_dimensions[col].width = 24
    sheet.freeze_panes = "A2"
    response = HttpResponse(
        content_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    )
    response["Content-Disposition"] = 'attachment; filename="MeRa-inventory.xlsx"'
    book.save(response)
    return response


def import_stock(file, actor):
    try:
        require(file.size <= 3000000, "Workbook exceeds 3 MB.")
        with ZipFile(file) as archive:
            require(
                sum(f.file_size for f in archive.infolist()) <= 20000000,
                "Workbook too large.",
            )
        file.seek(0)
        book = load_workbook(file, read_only=True, keep_links=False)
        sheet = book.active
        require(
            (sheet.max_row or 0) <= 10001 and sheet.max_column == 6,
            "Use the original template with up to 10,000 sizes.",
        )
        rows = sheet.iter_rows(values_only=True, max_col=6, max_row=sheet.max_row)
        require(list(next(rows)) == columns, "Keep the original headings.")
        changes = {}
        for i, (sku, _, _, size, current, delta) in enumerate(rows, 2):
            if delta in (0, None):
                continue
            require(
                type(delta) == int
                and type(current) == int
                and sku
                and sku not in changes,
                f"Invalid or duplicate entry on row {i}.",
            )
            changes[sku] = (current, delta, str(size))
        book.close()
    except ValidationError:
        raise
    except Exception as exc:
        raise ValidationError("Upload the original .xlsx template.") from exc
    require(changes, "Enter a signed quantity in the Change column.")
    items = list(Variant.objects.filter(sku__in=changes).order_by("pk"))
    require(len(items) == len(changes), "Unknown SKU. Download a fresh workbook.")
    for v in items:
        current, delta, size = changes[v.sku]
        require(v.size == size, "Size mismatch. Download a fresh workbook.")
        adjust(v.pk, delta, "Excel import", actor, current)


def save(form):
    form.is_valid(raise_exception=True)
    return form.save()


def save_size(d, actor):
    sku = str(d["sku"]).strip().upper()
    require(
        re.fullmatch("[A-Z0-9_-]{1,50}", sku),
        "Use letters, digits, underscores or hyphens for SKUs.",
    )
    if d.get("id"):
        v = Variant.objects.select_for_update().get(pk=d["id"])
        v.sku = sku
        v.save(update_fields=["sku"])
        return
    size = d["size"].strip().upper()
    require(0 < len(size) <= 10, "Enter a size up to 10 characters.")
    v = Variant.objects.create(product_id=d["product"], size=size, sku=sku, stock=0)
    adjust(v.pk, int(d["stock"]), "Opening balance", actor)


def order_change(d, actor):
    o = Order.objects.select_for_update().get(pk=d["id"])
    status = d["status"]
    allowed = {
        "Confirmed": ["Packed", "Cancelled"],
        "Packed": ["Shipped", "Cancelled"],
        "Shipped": ["Delivered", "Returned"],
        "Delivered": ["Returned"],
        "Review": ["Cancelled"],
    }
    require(
        o.payment and (o.status == status or status in allowed.get(o.status, [])),
        "Invalid status change. Refresh the order.",
    )
    if (
        o.status != status
        and status in ["Returned", "Cancelled"]
        and o.status != "Review"
    ):
        restore(o, status, actor)
    o.status = status
    o.tracking = d.get("tracking", "").strip()
    if o.tracking:
        URLValidator(schemes=["http", "https"])(o.tracking)
    if d.get("refunded") is True:
        require(
            status in ["Returned", "Cancelled"],
            "Cancel or return before recording a refund.",
        )
        o.refunded = True
    require(len(o.tracking) <= 200, "Tracking URL is too long.")
    o.save()


def staff_change(d):
    if d.get("id"):
        member = User.objects.get(pk=d["id"], is_staff=True, is_superuser=False)
        member.is_active = d["active"] is True
        member.save()
    else:
        email = d["email"].strip().lower()
        validate_email(email)
        validate_password(d["password"])
        member = User.objects.create_user(email, email, d["password"], is_staff=True)
    rights_set = set(d["rights"])
    require(
        rights_set and rights_set.issubset(areas),
        "Choose at least one staff permission.",
    )
    perms = Permission.objects.filter(
        content_type__app_label="shop", codename__in=["manage_" + a for a in areas]
    )
    member.user_permissions.remove(*perms)
    member.user_permissions.add(
        *perms.filter(codename__in=["manage_" + a for a in rights_set])
    )


@transaction.atomic
def change(action, request):
    d = request.data
    actor = request.user.username
    if action == "threshold":
        obj, _ = Store.objects.get_or_create(pk=1)
        obj.low_stock = serializers.IntegerField(
            min_value=0, max_value=1000000
        ).run_validation(d["low_stock"])
        obj.save(update_fields=["low_stock"])
    elif action == "product":
        p = Product.objects.select_for_update().get(pk=d["id"]) if d.get("id") else None
        form = ProductForm(p, data=d, partial=bool(p))
        product = save(form)
        if d.get("clear_photo") == "true":
            product.photo = ""
            product.save()
        for f in request.FILES.getlist("extra"):
            Photo.objects.create(
                product=product, image=serializers.ImageField().run_validation(f)
            )
        if hasattr(d, "getlist"):
            product.gallery.filter(pk__in=d.getlist("remove")).delete()
    elif action == "size":
        save_size(d, actor)
    elif action == "stock":
        reason = d["reason"].strip()
        require(
            reason and len(reason) <= 180 and int(d["delta"]),
            "Enter a non-zero change and a reason.",
        )
        adjust(d["id"], int(d["delta"]), reason, actor, int(d["expected"]))
    elif action == "import":
        import_stock(request.FILES["file"], actor)
    elif action == "order":
        order_change(d, actor)
    elif action == "store":
        store = Store.objects.select_for_update().first() or Store()
        require("low_stock" not in d, "Use inventory settings.")
        for field in ["workwear_cover", "casual_cover", "intro_video"]:
            if d.get("clear_" + field) == "true":
                setattr(store, field, "")
        save(Appearance(store, data=d, partial=True))
    elif action == "coupon":
        offer = Coupon.objects.get(pk=d["id"]) if d.get("id") else None
        save(Offer(offer, data=d))
    elif action == "staff":
        staff_change(d)


@never_cache
@api_view(["GET", "POST"])
@csrf_protect
def studio(request, action):
    if action == "login" and request.method == "POST":
        user = authenticate(
            request,
            username=request.data.get("username"),
            password=request.data.get("password"),
        )
        if not user or not rights(user):
            return Response(
                {"error": "Check your staff credentials and permissions."}, status=403
            )
        login(request, user)
        return Response({"csrf": get_token(request)})
    if action == "logout" and request.method == "POST":
        logout(request)
        return Response({"csrf": get_token(request)})
    allowed = rights(request.user)
    if not allowed:
        return Response({"error": "Staff access required."}, status=403)
    if request.method == "GET" and action == "dashboard":
        if "sales" in allowed or "inventory" in allowed:
            release_expired()
        return dashboard(request, allowed)
    if actions.get(action) not in allowed:
        return Response({"error": "Permission denied."}, status=403)
    if action == "export" and request.method == "GET":
        return export()
    if request.method != "POST" or action == "export":
        return Response(status=405)
    try:
        change(action, request)
        return Response({"ok": True})
    except ValidationError as e:
        return Response({"error": e.messages[0]}, status=400)
    except serializers.ValidationError as e:
        return Response({"error": str(e.detail)}, status=400)
    except IntegrityError:
        return Response(
            {"error": "Duplicate or invalid SKU, size, account or code."}, status=400
        )
    except (
        ObjectDoesNotExist,
        KeyError,
        TypeError,
        ValueError,
        AttributeError,
        OverflowError,
    ):
        return Response(
            {"error": "Check the submitted fields and refresh."}, status=400
        )
