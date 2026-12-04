from django.urls import path

from accounts.api_views import (
    role_list_create,
    role_update,
    permission_list,
    user_list_create,
    user_update,
)

from .api_views import (
    csrf,
    current_user,
    backup_run_list,
    create_policy_run,
    inventory_summary,
    login_view,
    logout_view,
    inventory_device_list_create,
    inventory_device_options,
    inventory_device_update,
    policy_detail,
    policy_list,
    inventory_catalog_save,
)

urlpatterns = [
    path("csrf/", csrf),
    path("accounts/users/", user_list_create),
    path("accounts/users/<int:user_id>/", user_update),
    path("accounts/roles/", role_list_create),
    path("accounts/roles/<int:role_id>/", role_update),
    path("accounts/permissions/", permission_list),
    path("auth/login/", login_view),
    path("auth/logout/", logout_view),
    path("auth/me/", current_user),
    path("inventory/summary/", inventory_summary),
    path("inventory/devices/", inventory_device_list_create),
    path("inventory/devices/<int:device_id>/", inventory_device_update),
    path("inventory/options/", inventory_device_options),
    path("inventory/catalogs/<str:catalog_type>/", inventory_catalog_save),
    path(
        "inventory/catalogs/<str:catalog_type>/<int:object_id>/",
        inventory_catalog_save,
    ),
    path("backups/policies/", policy_list),
    path("backups/policies/<int:policy_id>/", policy_detail),
    path("backups/policies/<int:policy_id>/runs/", create_policy_run),
    path("backups/runs/", backup_run_list),
]
