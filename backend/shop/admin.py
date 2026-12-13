from django.contrib import admin
from .models import Store, Product, Variant, Photo, Subscriber, Order

admin.site.site_header = "MeRa studio"


class Sizes(admin.TabularInline):
    model = Variant
    readonly_fields = ["stock"]
    can_delete = False

    def has_add_permission(self, request, obj=None):
        return False


class Pictures(admin.TabularInline):
    model = Photo
    extra = 1


@admin.register(Product)
class Products(admin.ModelAdmin):
    inlines = [Sizes, Pictures]
    list_display = ["name", "collection", "price", "published"]
    list_filter = ["collection", "published"]
    list_editable = ["price", "published"]


@admin.register(Order)
class Orders(admin.ModelAdmin):
    list_display = ["__str__", "created", "total", "status", "tracking"]
    list_filter = ["status"]
    readonly_fields = [
        "user",
        "address",
        "total",
        "items",
        "provider",
        "payment",
        "created",
    ]

    def has_add_permission(self, request):
        return False

    def has_delete_permission(self, request, obj=None):
        return False

    readonly_fields += ["status", "coupon", "discount", "goods_cost", "refunded"]


@admin.register(Store)
class StoreAdmin(admin.ModelAdmin):
    def has_add_permission(self, request):
        return not Store.objects.exists() and super().has_add_permission(request)

    def has_delete_permission(self, request, obj=None):
        return False


admin.site.register(Subscriber)
