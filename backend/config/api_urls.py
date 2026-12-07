from django.urls import path

from accounts.api_views import (
    role_list_create,
    role_update,
    permission_list,
    user_list_create,
    user_update,
)
from backups.api_views import (
    backup_device_options,
    backup_run_list,
    create_policy_run,
    policy_detail,
    policy_list,
)

from .api_views import (
    csrf,
    current_user,
    backup_settings,
    change_own_password,
    configuration_overview,
    credential_profile_list_create,
    credential_profile_update,
    inventory_summary,
    login_view,
    logout_view,
    inventory_device_list_create,
    inventory_device_options,
    inventory_device_update,
    inventory_catalog_save,
    oxidized_configuration,
    test_oxidized_connection,
)

urlpatterns = [
    path("csrf/", csrf),
    path("configuration/overview/", configuration_overview),
    path("configuration/oxidized/", oxidized_configuration),
    path("configuration/oxidized/test/", test_oxidized_connection),
    path("configuration/backup-settings/", backup_settings),
    path("configuration/credentials/", credential_profile_list_create),
    path(
        "configuration/credentials/<int:profile_id>/",
        credential_profile_update,
    ),
    path("accounts/users/", user_list_create),
    path("accounts/users/<int:user_id>/", user_update),
    path("accounts/roles/", role_list_create),
    path("accounts/roles/<int:role_id>/", role_update),
    path("accounts/permissions/", permission_list),
    path("auth/login/", login_view),
    path("auth/logout/", logout_view),
    path("auth/change-password/", change_own_password),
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
    path("backups/devices/", backup_device_options),
    path("backups/runs/", backup_run_list),
]
