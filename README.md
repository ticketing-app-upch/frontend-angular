# Demo 4 · AlpaTeck (frontend)

Esta rama integra el último Demo 3 con cola virtual, aprobación de eventos y el panel Mercado. El repositorio sigue en modo mock; la integración PHP/Python y los límites de cada HU están detallados en [la revisión de Demo4](REVISION_HU_DEMO4.md).

## Base heredada de Demo 3

Esta rama presenta las épicas 2 y 3 con datos de prueba locales. Parte de la base de autenticación y administración de Demo 2. El alcance está contrastado con el backlog específico de Demo 3.

[Revisión de cobertura HU y límites del frontend](REVISION_HU_DEMO3.md).

## Fuentes de alcance

- [Backlog específico de Demo 3](https://docs.google.com/spreadsheets/d/1OVCKw5iUykEIbMcC_lXoJPvdsiNQK0slApaCRojbNAk/edit): HU-09 a HU-16 y HU-21.
- [Documento del proyecto](https://docs.google.com/document/d/1aYndYjXIGhOfS65gEhUG8tgTSAvvXf6YjlAaRVTzvl4/edit): Demo 2 corresponde a la épica 1; Demo 3, a las épicas 2 y 3.
- [Recintos compartidos del grupo](https://drive.google.com/drive/folders/1aXdDs-vaDtalNcmsiOck67E8RABK8fCK): los originales de Monumental, Nacional y San Marcos se conservan junto con los nuevos planos en `public/recintos/`.

## Funciones listas para revisar

| HU | Pantalla o comportamiento |
| --- | --- |
| 07–08 | `/admin/usuarios`: asistentes y organizadores, filtros de rol/estado, confirmación antes de desactivar, reactivación inmediata y bloqueo de login de cuentas inactivas. El administrador no puede desactivar a otro administrador. |
| 09 | `/eventos`: catálogo de eventos publicados y futuros, filtros por categoría, fecha y recinto. |
| 10–11 | `/organizador/eventos` y `/organizador/eventos/nuevo`: eventos propios, creación con uno de 15 recintos predefinidos, aforos fijos, mapa y precios positivos por zona. |
| 12–13 | Corazones y `/attendee/favorites`: favoritos persistidos por cuenta en este navegador. |
| 21 | Copiar enlace desde catálogo o detalle; la ruta compartida conserva el destino tras iniciar sesión. |
| 14 | `/comprar/:id`: zonas seleccionables directamente sobre el plano, límite de seis entradas, resumen, disponibilidad y pasarela **simulada** con datos ficticios. |
| 15–16 | `/mis-entradas` y `/validar/:code`: una tarjeta, código y QR estático por cada entrada; vista pública y PDF local. |

Los recintos nuevos se pueden elegir al crear un evento y ya tienen eventos de ejemplo para probar la compra: `ev-16` (Estadio Nacional), `ev-7` (Estadio San Marcos) y `ev-2` (Estadio Monumental). Los aforos y zonas son **valores de maqueta**, no capacidades oficiales certificadas.

En Demo 3, el precio que publica el organizador es el precio final por entrada. El catálogo, detalle, selección, resumen y pago muestran el mismo importe, sin comisión de servicio ni ajuste dinámico. La estructura de órdenes conserva el campo `fee` con valor cero por compatibilidad; compras locales antiguas mantienen el importe que ya registraron.

## Banners del organizador

Los dos archivos son obligatorios y deben ser distintos. El navegador valida para ambos: extensión `.jpg` o `.jpeg`, tipo y contenido JPEG, tamaño máximo de 2 MiB, dimensiones mínimas 1920 × 480 px y proporción exacta 4:1. El formulario muestra el motivo del rechazo y no permite publicar sin las dos imágenes válidas. La portada aparece arriba del detalle; la imagen secundaria cierra la ficha después del plano y los precios.

## Conectar con el backend

Copia `.env.example` a `.env` y ajusta `API_BACKEND_URL`, `API_PRICING_URL`, `USE_MOCK`, `USE_MOCK_AUTH` y `RECAPTCHA_SITE_KEY`. `npm start` y `npm run build` ejecutan `scripts/set-env.mjs`, que aplica esos valores a `src/enviroments/enviroment*.ts`. Cada llamada a PHP usa `API_BACKEND_URL` más el endpoint, como `http://localhost:8080/api/events`. Los valores del repositorio usan la maqueta en desarrollo y el backend publicado en producción. Mantén la configuración de cada ambiente en `.env` o en las variables del proveedor.

**Despliegue en Vercel/Netlify:** el `.env` no viaja al build (está en `.gitignore`), así que define las mismas variables en el panel del proveedor (Environment Variables, entorno **Production** y **Preview**; Vercel las inyecta como `process.env` durante el build):

| Variable | Ejemplo (producción) |
| --- | --- |
| `API_BACKEND_URL` | `https://alpateck-backend.onrender.com/api` |
| `API_PRICING_URL` | `https://alpateck-backend.onrender.com/api` |
| `USE_MOCK` | `false` |
| `USE_MOCK_AUTH` | `false` |
| `RECAPTCHA_SITE_KEY` | Clave pública de reCAPTCHA v2 (casilla) para el dominio del frontend |

`scripts/set-env.mjs` prioridad: variables del proceso > `.env` > valores del repo (dev: mock, prod: backend real). Si `USE_MOCK=false` sin `API_BACKEND_URL`, el build falla con un mensaje en claro; si falta `USE_MOCK` junto a una URL, avisa en el log y respeta el valor del archivo.

### Demo 5

- **Inicio de sesión (HU-32).** Configura `RECAPTCHA_SITE_KEY` antes de compilar, con el dominio del frontend autorizado en Google. Para desarrollo con la API, usa una clave de desarrollo con `localhost` autorizado. El login real necesita el backend con HU-32 y su `RECAPTCHA_SECRET_KEY` en el entorno privado de PHP. En modo local con `USE_MOCK_AUTH=true`, puedes probar con las cuentas de maqueta. Si configuras la clave pública también se muestra el widget.
- **Panel del organizador (HU-20).** Abre **Panel** para ver la recaudación y el aforo vendido general, o **Mis eventos → Ventas** para el total del evento y el detalle por zona. Con la API conectada, ambos usan el reporte de ventas confirmadas. El aforo general se calcula dividiendo las entradas vendidas de todos los eventos incluidos entre la suma de sus aforos.

## Ejecutar junto con el MVP

En `C:\Users\jessz\OneDrive\Escritorio\Ticketing-frontend`, con las dependencias ya instaladas, levanta el MVP:

```powershell
npm.cmd run start -- --port 4200
```

En otra terminal, desde esta carpeta `Plataforma de Ticketing\Demo 3`, levanta Demo 3:

```powershell
npm.cmd run start -- --port 4201
```

Abre [MVP](http://localhost:4200) y [Demo 3](http://localhost:4201). En el login hay botones para completar las credenciales de prueba de cliente, organizador y administrador.

## Límites de esta maqueta

- Los usuarios, eventos y tickets de Demo 3 se guardan en `localStorage` de `localhost:4201`. La compra no cobra dinero ni envía números de tarjeta a un servicio.
- Para probar HU-04, el vencimiento local se configura en minutos mediante `sessionDurationMinutes` en los archivos de `src/enviroments/` (15 minutos en esta maqueta).
- El QR enlaza a `/validar/:code`; la consulta de compras creadas localmente funciona en el navegador que las registró. Para validar el mismo ticket en otro dispositivo se necesita el backend.
- El reporte de ventas completo de HU-20, la cola virtual, antiscalping y la aprobación administrativa pertenecen a Demo 4.
- Seguridad de sesión, inventario concurrente, cola y riesgo de fraude deben ser verificados por backend cuando se integre. Las comprobaciones de esta carpeta son solo de interfaz.

Cambiar los datos semilla en `src/app/core/mock/mock-data.ts` restablece automáticamente la base local de prueba al recargar, para evitar mezclar eventos nuevos con una semilla anterior.
