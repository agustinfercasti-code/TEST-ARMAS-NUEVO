# Test de Armas — Temas I al VII (v2)

Aplicación web tipo test (sin dependencias externas ni compilación) lista para subir a **GitHub** y publicar gratis en **GitHub Pages**.

Incluye las **423 preguntas** extraídas de los PDFs originales (`tema1r_es.pdf` a `tema7r_es.pdf`), con las respuestas válidas detectadas del texto en negrita del documento fuente.

## Qué puedes hacer en esta versión

1. **Test por tema:** tarjetas individuales para **Tema I al VII** con tu precisión acumulada, contador de fallos pendientes, selector de nº de preguntas (`10`, `20`, `30`, `50` o todas) y botón directo para repasar solo los fallos de ese tema.
2. **Combinar temas:** elige los temas que quieras y decide entre **mezcla aleatoria/proporcional** o **reparto equitativo** (mismo nº de preguntas por cada tema elegido), con vista previa del reparto antes de empezar.
3. **Todo el banco junto (423 preguntas):** simulacro completo con las 423 preguntas en orden (`Tema I → Tema VII`) o mezcladas, con **autoguardado automático** para pausar y continuar donde lo dejaste.
4. **Banco de preguntas falladas (`Fallos`):** pestaña dedicada con:
   - Preguntas **pendientes**, **todas las históricas** y **superadas tras fallarlas**.
   - Contador de veces fallada (`×N`), fecha del último fallo, búsqueda, filtro por tema, orden por frecuencia/fecha/tema, toggle para mostrar/ocultar `✓ OK` y botón **Marcar dominada**.
   - Gráfico de barras de fallos pendientes vs superados por tema.
   - Botones de test directo (`Fallos pendientes`, `Fallos históricos` o `Test de esta lista`) y exportación a **CSV**.
5. **Gráficos por tema en cada test:**
   - Al terminar **cualquier test** (y al abrir cualquier test pasado desde **Progreso**): gráfico **donut** global, gráfico de **barras apiladas por tema** (aciertos, fallos y en blanco), gráfico de **% de acierto por tema** frente al umbral de aprobado, tabla detallada y botón **Imprimir / PDF**.
   - En **Progreso**: gráficos acumulados por tema, **gráfico de evolución test a test** filtrable por nota global o por **un tema concreto**, donde cada punto es clicable para abrir los gráficos de ese test, más el historial con mini barras por tema.
6. **Extras:** modo **Estudio** (corrección al instante) y **Examen** (al final), temporizador opcional, barajar preguntas y/o opciones A/B/C, **Banco completo** con buscador, modo oscuro/claro, atajos de teclado (`A`/`B`/`C` o `1`/`2`/`3`, `←`/`→`, `Enter`) y exportación/importación de progreso en `.json`.

## Estructura del proyecto

```text
app-test-armas/
├── index.html                        # Interfaz principal (6 vistas)
├── styles.css                        # Estilos responsivos + impresión PDF + modo oscuro
├── charts.js                         # Motor propio de gráficos SVG (sin CDNs, funciona offline)
├── app.js                            # Lógica de tests, autoguardado, fallos e historial
├── manifest.json                     # Metadatos para instalar en pantalla de inicio
├── .nojekyll                         # Desactiva Jekyll en GitHub Pages
├── .gitignore                        # Archivos ignorados por Git
├── .github/workflows/pages.yml       # Despliegue automático en GitHub Pages
├── data/
│   ├── preguntas.json                # Banco completo en JSON (423 preguntas)
│   ├── preguntas.js                  # Versión JS para abrir index.html sin servidor local
│   ├── preguntas.csv                 # Exportación CSV (UTF-8 con ;)
│   └── test_armas_temas_1_al_7.xlsx  # Libro Excel con Resumen y ✓ OK por tema
└── scripts/
    └── excel_to_json.py              # Regenera JSON, JS y CSV al editar el Excel
```

## Cómo subirlo o actualizarlo en GitHub

### Desde la web (sin terminal)
1. Crea un repositorio en GitHub (público para GitHub Pages gratis) o abre el que ya tengas.
2. Descomprime `app-test-armas-github-v2.zip` y sube el contenido de `app-test-armas/` (incluidos `charts.js`, `data/`, `scripts/` y `.github/`).
3. En **Settings → Pages**, selecciona **GitHub Actions** (o rama `main` / `/ (root)`).

### Por terminal con Git
```bash
cd app-test-armas
git init
git add .
git commit -m "v2: test por tema, combinados, banco completo, banco de fallos y gráficos por test"
git branch -M main
git remote add origin https://github.com/TU_USUARIO/test-armas.git
git push -u origin main
```

## Editar el banco de preguntas

1. Modifica `data/test_armas_temas_1_al_7.xlsx` (cambia la letra en la columna **Válida** para actualizar automáticamente las casillas `OK`).
2. Ejecuta:
   ```bash
   pip install openpyxl
   python scripts/excel_to_json.py
   ```
3. Sube los cambios a GitHub.

## Nota sobre los datos

Las respuestas válidas proceden del texto marcado en **negrita** en los siete PDFs originales (con la limpieza del encabezado en Tema IV, pregunta 60). El progreso v1 (`test_armas_progreso_v1`) se migra automáticamente al abrir la v2 en el mismo navegador.
