import os, hmac, json, requests
from datetime import timedelta
from django.conf import settings
from django.contrib.auth import authenticate, login, logout, get_user_model
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError
from django.core.validators import validate_email
from django.core.mail import send_mail
from django.db import transaction, IntegrityError
from .inventory import adjust, restore, discount
from django.http import JsonResponse
from django.middleware.csrf import get_token
from django.utils.timezone import now
from django.views.decorators.csrf import csrf_exempt, csrf_protect
from rest_framework.decorators import api_view
from rest_framework.response import Response
from rest_framework import serializers
from .models import Product, Variant, Order, Subscriber, Address, Store

key = os.getenv("RAZORPAY_KEY_ID")
secret = os.getenv("RAZORPAY_KEY_SECRET")
demo = settings.DEBUG and not key and not secret


class Delivery(serializers.Serializer):
    name = serializers.CharField(max_length=100)
    phone = serializers.RegexField(r"^\d{10}$")
    email = serializers.EmailField()
    street = serializers.CharField(max_length=300)
    city = serializers.CharField(max_length=100)
    state = serializers.CharField(max_length=100)
    pin = serializers.RegexField(r"^[1-9]\d{5}$")


class Line(serializers.Serializer):
    variant = serializers.IntegerField(min_value=1)
    qty = serializers.IntegerField(min_value=1, max_value=50)


def require(ok, msg):
    if not ok:
        raise ValidationError(msg)


def gateway(path, data=None):
    r = requests.request(
        "POST" if data else "GET",
        "https://api.razorpay.com/v1/" + path,
        auth=(key, secret),
        json=data,
        timeout=10,
    )
    r.raise_for_status()
    return r.json()


def coming():
    return Store.objects.filter(coming_soon=True).exists()


@transaction.atomic
def release_expired():
    for order in (
        Order.objects.select_for_update()
        .filter(status="Pending", created__lt=now() - timedelta(minutes=20))
        .order_by("id")
    ):
        restore(order, "Expired", "System")
        order.status = "Expired"
        order.save()


@transaction.atomic
def reserve(user, lines, address, total, code=""):
    require(not coming(), "The store is coming soon.")
    require(demo or (key and secret), "Payments are unavailable.")
    items = []
    amount = 0
    cost = 0
    order = Order(user=user, address=address)
    for line in sorted(lines, key=lambda l: l["variant"]):
        v = (
            Variant.objects.select_for_update()
            .select_related("product")
            .filter(pk=line["variant"], product__published=True, product__price__gt=0)
            .exclude(product__photo="")
            .first()
        )
        q = line["qty"]
        require(v and v.stock >= q, "This size is unavailable. Refresh your bag.")
        adjust(v.pk, -q, f"Reserved {order}", "Checkout")
        cost = (
            cost + q * v.product.cost
            if cost is not None and v.product.cost is not None
            else None
        )
        items.append(
            dict(
                **line,
                name=v.product.name,
                size=v.size,
                price=v.product.price,
                sku=v.sku,
                color=v.product.color,
            )
        )
        amount += v.product.price * q
    order.coupon = code
    order.goods_cost = cost
    order.discount = discount(code, amount)
    amount -= order.discount
    require(items and amount == total, "Your bag has changed. Refresh before paying.")
    order.items = items
    order.total = amount
    order.provider = (
        "demo_" + order.id.hex
        if demo
        else gateway(
            "orders", dict(amount=amount * 100, currency="INR", receipt=str(order.id))
        )["id"]
    )
    order.save()
    return order


@transaction.atomic
def settle(payment):
    order = Order.objects.select_for_update().get(provider=payment["order_id"])
    require(
        payment["status"] == "captured"
        and payment["amount"] == order.total * 100
        and payment["currency"] == "INR",
        "Payment could not be verified.",
    )
    if not order.payment:
        order.payment = payment["id"]
        order.status = "Confirmed" if order.status == "Pending" else "Review"
        order.save()
        if order.status == "Confirmed":
            transaction.on_commit(
                lambda: send_mail(
                    f"MeRa order {order} confirmed",
                    f'Thank you, {order.address["name"]}. Your order {order} for INR {order.total} is confirmed.',
                    settings.DEFAULT_FROM_EMAIL,
                    [order.address["email"]],
                ),
                robust=True,
            )
    return order


def signed(token, body, sig):
    return bool(
        token
        and sig
        and hmac.compare_digest(hmac.digest(token.encode(), body, "sha256").hex(), sig)
    )


@csrf_exempt
def webhook(request):
    if not signed(
        os.getenv("RAZORPAY_WEBHOOK_SECRET"),
        request.body,
        request.headers.get("X-Razorpay-Signature"),
    ):
        return JsonResponse({}, status=403)
    event = json.loads(request.body)
    if event["event"] == "payment.captured":
        settle(event["payload"]["payment"]["entity"])
    return JsonResponse({})


def account(user):
    if not user:
        return {}
    return dict(
        email=user.email,
        addresses=list(user.address_set.values_list("data", flat=True)),
        orders=[
            dict(
                number=str(o),
                status=o.status,
                total=o.total,
                items=o.items,
                tracking=o.tracking,
            )
            for o in user.order_set.filter(payment__isnull=False).order_by("-created")
        ],
    )


@api_view(["GET", "POST"])
@csrf_protect
def api(request, action):
    user = request.user if request.user.is_authenticated else None
    if request.method == "GET":
        if action == "profile":
            return Response(dict(csrf=get_token(request), profile=account(user)))
        if action != "catalog":
            return Response(status=404)
        release_expired()
        store = Store.objects.first() or Store()
        soon = store.coming_soon
        products = [
            dict(
                id=p.pk,
                name=p.name,
                color=p.color,
                material=p.material,
                description=p.description,
                collection=p.collection,
                price=0 if soon else p.price,
                images=[p.photo.url] + [i.image.url for i in p.gallery.all()],
                sizes=[
                    dict(id=v.pk, size=v.size, stock=v.stock) for v in p.sizes.all()
                ],
            )
            for p in Product.objects.filter(published=True)
            .exclude(photo="")
            .prefetch_related("sizes", "gallery")
            .order_by("-id")
        ]
        covers = {}
        for name, field in [
            ("Workwear", store.workwear_cover),
            ("Casual", store.casual_cover),
        ]:
            covers[name] = (
                field.url
                if field
                else next(
                    (p["images"][0] for p in products if p["collection"] == name), None
                )
            )
        return Response(
            dict(
                products=products,
                demo=demo,
                covers=covers,
                headline=store.headline,
                emphasis=store.emphasis,
                tagline=store.tagline,
                story=store.story,
                intro=store.intro_video.url if store.intro_video else None,
            )
        )
    d = request.data
    try:
        if action == "coupon":
            code = str(d.get("code", "")).strip().upper()
            require(
                code and type(d["amount"]) == int and d["amount"] > 0,
                "Enter a coupon code.",
            )
            return Response(dict(code=code, discount=discount(code, d["amount"])))
        if action in ["login", "register", "notify"]:
            email = d["email"].strip().lower()
            validate_email(email)
            if action == "notify":
                Subscriber.objects.get_or_create(product_id=d["product"], email=email)
                return Response({})
            password = d["password"]
            if action == "register":
                validate_password(password)
                get_user_model().objects.create_user(
                    username=email, email=email, password=password
                )
            user = authenticate(username=email, password=password)
            require(user, "Check your email and password.")
            login(request, user)
        elif action == "logout":
            logout(request)
            user = None
        elif action in ["address", "checkout"]:
            delivery = Delivery(data=d["address"])
            require(
                delivery.is_valid(),
                "Check your address, 10-digit phone and 6-digit PIN.",
            )
            if action == "address":
                require(user, "Sign in first.")
                Address.objects.get_or_create(user=user, data=delivery.validated_data)
            else:
                lines = Line(data=d["items"], many=True)
                require(lines.is_valid(), "Check your bag.")
                release_expired()
                order = reserve(
                    user,
                    lines.validated_data,
                    delivery.validated_data,
                    d["total"],
                    str(d.get("code", "")).strip().upper(),
                )
                if demo:
                    settle(
                        dict(
                            id=order.provider,
                            order_id=order.provider,
                            amount=order.total * 100,
                            status="captured",
                            currency="INR",
                        )
                    )
                    return Response(dict(number=str(order)))
                return Response(
                    dict(key=key, order_id=order.provider, amount=order.total * 100)
                )
        elif action == "verify":
            pid = d["razorpay_payment_id"]
            oid = d["razorpay_order_id"]
            require(
                signed(secret, f"{oid}|{pid}".encode(), d["razorpay_signature"]),
                "Invalid payment signature.",
            )
            payment = gateway("payments/" + pid)
            require(payment["order_id"] == oid, "Order mismatch.")
            order = settle(payment)
            require(
                order.status != "Review",
                "Payment received after reservation expired. Contact the store.",
            )
            return Response(dict(number=str(order)))
        else:
            return Response(status=404)
        return Response(dict(csrf=get_token(request), profile=account(user)))
    except ValidationError as e:
        return Response(dict(error=e.messages[0]), status=400)
    except IntegrityError:
        return Response(
            dict(error="Already registered or invalid details."), status=400
        )
    except (TypeError, KeyError, ValueError, Order.DoesNotExist):
        return Response(dict(error="Check your details."), status=400)
    except requests.RequestException:
        return Response(
            dict(
                error="Payment service unavailable. Check your payment status before retrying."
            ),
            status=502,
        )
