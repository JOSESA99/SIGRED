# Despliegue persistente de Django en la VM

SIGRED debe ejecutarse con Gunicorn como servicio systemd y mantenerse enlazado a
loopback. El acceso externo debe realizarse mediante túnel SSH o un proxy
institucional autorizado.

## Variables de entorno

Crear `backend/.env` fuera de Git con permisos `600` y las claves:

- `DJANGO_SECRET_KEY`
- `DJANGO_DEBUG=false`
- `DJANGO_ALLOWED_HOSTS=127.0.0.1,localhost`
- `DB_NAME`
- `DB_USER`
- `DB_PASSWORD`
- `DB_HOST=127.0.0.1`
- `DB_PORT=1433`
- `DB_DRIVER=ODBC Driver 18 for SQL Server`
- `CORS_ALLOWED_ORIGINS`
- `CSRF_TRUSTED_ORIGINS=http://127.0.0.1:5173,http://localhost:5173`
- `EMAIL_HOST`
- `EMAIL_PORT=587`
- `EMAIL_USE_TLS=true`
- `EMAIL_HOST_USER`
- `EMAIL_HOST_PASSWORD`
- `DEFAULT_FROM_EMAIL`

Configurar las variables SMTP solo en el `.env` privado del backend. No almacenar
la contraseña en comandos visibles ni publicar el archivo. Si `EMAIL_HOST` está
vacío, SIGRED usa un backend local que no transmite correo y las alertas no se
envían. En Configuración, el botón de prueba envía un mensaje al destinatario
guardado en los parámetros generales; un fallo de entrega se informa en pantalla
y en los logs de Gunicorn.

## Comandos de instalación

```bash
cd ~/sigred-app/backend
source .venv/bin/activate
python -m pip install -r requirements.txt
python manage.py collectstatic --noinput
python manage.py check
```

No ejecutar `migrate` sobre la base restaurada hasta validar que las migraciones
existentes estén completas.

## Unidad systemd

```ini
[Unit]
Description=SIGRED Django
After=network.target mssql-server.service

[Service]
Type=simple
User=santiago
WorkingDirectory=/home/santiago/sigred-app/backend
EnvironmentFile=/home/santiago/sigred-app/backend/.env
Environment=PATH=/home/santiago/sigred-app/backend/.venv/bin
ExecStart=/home/santiago/sigred-app/backend/.venv/bin/gunicorn config.wsgi:application --bind 127.0.0.1:8000 --workers 2 --timeout 120
Restart=on-failure
RestartSec=5

[Install]
WantedBy=multi-user.target
```
