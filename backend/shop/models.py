import uuid
from django.core.validators import FileExtensionValidator
from django.conf import settings
from django.db import models as m


class Store(m.Model):
    class Meta:
        permissions = [
            (f"manage_{area}", f"Manage {area} in MeRa")
            for area in ("inventory", "sales", "marketing")
        ]

    headline = m.CharField(max_length=30, default="Quietly")
    emphasis = m.CharField(max_length=30, default="polished.")
    tagline = m.CharField(
        max_length=150, default="Thoughtful pieces for workdays and everything after."
    )
    story = m.TextField(
        default="We design for the hours between your first meeting and your last plan. Easy silhouettes, considered fabrics and colours that work together, day after day."
    )
    low_stock = m.PositiveIntegerField(default=5)
    workwear_cover = m.ImageField(upload_to="store", blank=True)
    casual_cover = m.ImageField(upload_to="store", blank=True)
    intro_video = m.FileField(
        upload_to="store",
        blank=True,
        validators=[FileExtensionValidator(["mp4", "webm"])],
    )
    coming_soon = m.BooleanField(default=False)

    def save(self, *args, **kwargs):
        self.pk = 1
        super().save(*args, **kwargs)

    def __str__(self):
        return "MeRa"


class Product(m.Model):
    name = m.CharField(max_length=100)
    collection = m.CharField(
        max_length=20, choices=[("Casual", "Casual"), ("Workwear", "Workwear")]
    )
    material = m.CharField(max_length=80)
    color = m.CharField(max_length=50)
    description = m.TextField()
    cost = m.PositiveIntegerField(null=True, blank=True)
    price = m.PositiveIntegerField(
        help_text="INR, whole rupees. Zero enables notifications only."
    )
    photo = m.ImageField(
        upload_to="products",
        blank=True,
        help_text="Cover photo required for storefront visibility.",
    )
    published = m.BooleanField(default=True)

    def __str__(self):
        return self.name


class Photo(m.Model):
    product = m.ForeignKey(Product, on_delete=m.CASCADE, related_name="gallery")
    image = m.ImageField(upload_to="products")


class Variant(m.Model):
    product = m.ForeignKey(Product, on_delete=m.CASCADE, related_name="sizes")
    size = m.CharField(max_length=10)
    sku = m.CharField(max_length=50, unique=True, blank=True, null=True)
    stock = m.PositiveIntegerField()

    class Meta:
        unique_together = ("product", "size")


class Subscriber(m.Model):
    product = m.ForeignKey(Product, on_delete=m.CASCADE)
    email = m.EmailField()

    class Meta:
        unique_together = ("product", "email")

    def __str__(self):
        return f"{self.product} — {self.email}"


class Address(m.Model):
    user = m.ForeignKey(settings.AUTH_USER_MODEL, on_delete=m.CASCADE)
    data = m.JSONField()


class Order(m.Model):
    id = m.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = m.ForeignKey(settings.AUTH_USER_MODEL, null=True, on_delete=m.SET_NULL)
    address = m.JSONField()
    items = m.JSONField()
    total = m.PositiveIntegerField()
    created = m.DateTimeField(auto_now_add=True)
    provider = m.CharField(max_length=100, unique=True, null=True)
    payment = m.CharField(max_length=100, unique=True, null=True)
    status = m.CharField(
        max_length=25,
        default="Pending",
        choices=[
            (s, s)
            for s in [
                "Pending",
                "Expired",
                "Confirmed",
                "Review",
                "Packed",
                "Shipped",
                "Delivered",
                "Cancelled",
                "Returned",
            ]
        ],
    )
    coupon = m.CharField(max_length=32, blank=True)
    discount = m.PositiveIntegerField(default=0)
    goods_cost = m.PositiveIntegerField(null=True)
    refunded = m.BooleanField(default=False)
    tracking = m.URLField(blank=True)

    def __str__(self):
        return "MR-" + self.id.hex[:10].upper()


class Movement(m.Model):
    variant = m.ForeignKey(Variant, on_delete=m.PROTECT)
    created = m.DateTimeField(auto_now_add=True)
    delta = m.IntegerField()
    balance = m.PositiveIntegerField()
    reason = m.CharField(max_length=180)
    actor = m.CharField(max_length=150)


class Coupon(m.Model):
    code = m.CharField(max_length=32, unique=True)
    percent = m.PositiveIntegerField()
    minimum = m.PositiveIntegerField(default=0)
    active = m.BooleanField(default=True)
    expires = m.DateField(blank=True, null=True)
