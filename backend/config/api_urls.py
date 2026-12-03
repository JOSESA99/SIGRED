from django.urls import path

from .api_views import (
    csrf,
    current_user,
    inventory_summary,
    login_view,
    logout_view,
    policy_detail,
    policy_list,
)

urlpatterns = [
    path("csrf/", csrf),
    path("auth/login/", login_view),
    path("auth/logout/", logout_view),
    path("auth/me/", current_user),
    path("inventory/summary/", inventory_summary),
    path("backups/policies/", policy_list),
    path("backups/policies/<int:policy_id>/", policy_detail),
]
