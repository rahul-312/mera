from datetime import datetime
from zoneinfo import ZoneInfo
from django.core.exceptions import ValidationError
from django.db import transaction
from .models import Variant, Movement, Coupon


@transaction.atomic
def adjust(pk, delta, reason, actor, expected=None):
    item = Variant.objects.select_for_update().get(pk=pk)
    if expected is not None and item.stock != expected:
        raise ValidationError(f"Stock changed for {item.sku}. Refresh before updating.")
    if item.stock + delta < 0 or item.stock + delta > 2147483647:
        raise ValidationError("Check available stock and adjustment quantity.")
    item.stock += delta
    item.save(update_fields=["stock"])
    Movement.objects.create(
        variant=item, delta=delta, balance=item.stock, reason=reason, actor=actor
    )


def restore(order, reason, actor):
    for line in sorted(order.items, key=lambda l: l["variant"]):
        adjust(line["variant"], line["qty"], f"{reason} {order}", actor)


def discount(code, amount):
    if not code:
        return 0
    offer = Coupon.objects.filter(code=code, active=True).first()
    today = datetime.now(ZoneInfo("Asia/Kolkata")).date()
    if not offer or (offer.expires and offer.expires < today):
        raise ValidationError("Coupon invalid or expired.")
    if amount < offer.minimum:
        raise ValidationError(f"Minimum order INR {offer.minimum}.")
    return amount * offer.percent // 100
