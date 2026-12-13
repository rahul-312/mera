from django.conf import settings
from django.conf.urls.static import static
from django.contrib import admin
from django.urls import path
from shop.studio import studio
from shop.views import api, webhook

urlpatterns = [
    path("admin/", admin.site.urls),
    path("api/studio/<str:action>/", studio),
    path("api/webhook/", webhook),
    path("api/<str:action>/", api),
] + static(settings.MEDIA_URL, document_root=settings.MEDIA_ROOT)
