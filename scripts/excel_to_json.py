#!/usr/bin/env python3
"""Regenera data/preguntas.json, data/preguntas.js y data/preguntas.csv
a partir de la hoja «Todas las preguntas» de data/test_armas_temas_1_al_7.xlsx.

Uso:
    pip install openpyxl
    python scripts/excel_to_json.py
"""
import csv
import json
import os
import openpyxl

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
XLSX_PATH = os.path.join(ROOT, "data", "test_armas_temas_1_al_7.xlsx")
JSON_PATH = os.path.join(ROOT, "data", "preguntas.json")
JS_PATH = os.path.join(ROOT, "data", "preguntas.js")
CSV_PATH = os.path.join(ROOT, "data", "preguntas.csv")

TITULOS_TEMA = {
    1: "Funcionamiento de las armas",
    2: "Categoría de las armas según el vigente Reglamento de Armas",
    3: "Circulación, revista y transferencias de armas",
    4: "Documentación para la tenencia y uso de armas",
    5: "Régimen sancionador",
    6: "Reparación, prueba y depósito de armas",
    7: "Armas de colección",
}

ROM_TO_NUM = {
    "Tema I": 1, "Tema II": 2, "Tema III": 3, "Tema IV": 4,
    "Tema V": 5, "Tema VI": 6, "Tema VII": 7,
}

def main():
    wb = openpyxl.load_workbook(XLSX_PATH, data_only=True)
    ws = wb["Todas las preguntas"]

    preguntas = []
    for row in ws.iter_rows(min_row=5, values_only=True):
        qid, tema, num, apartado, pregunta, opt_a, _, opt_b, _, opt_c, _, valida, pag = row[:13]
        if not qid or not pregunta:
            continue
        tema_str = str(tema).strip()
        tema_num = ROM_TO_NUM.get(tema_str, 0)
        valida_str = str(valida).strip().upper()
        if valida_str not in ("A", "B", "C"):
            raise ValueError(f"Respuesta válida incorrecta en {qid}: {valida!r}")
        preguntas.append({
            "id": str(qid).strip(),
            "tema_num": tema_num,
            "tema": tema_str,
            "tema_titulo": TITULOS_TEMA.get(tema_num, ""),
            "apartado": str(apartado or "").strip(),
            "num": int(num),
            "pagina_tema": None,
            "pagina_pdf_unificado": int(pag) if pag is not None else None,
            "pregunta": str(pregunta).strip(),
            "opciones": {
                "A": str(opt_a or "").strip(),
                "B": str(opt_b or "").strip(),
                "C": str(opt_c or "").strip(),
            },
            "valida": valida_str,
        })

    with open(JSON_PATH, "w", encoding="utf-8") as f:
        json.dump(preguntas, f, ensure_ascii=False, indent=2)

    with open(JS_PATH, "w", encoding="utf-8") as f:
        f.write("// Generado automáticamente por scripts/excel_to_json.py\n")
        f.write("window.PREGUNTAS_DATA = ")
        json.dump(preguntas, f, ensure_ascii=False, indent=2)
        f.write(";\n")

    with open(CSV_PATH, "w", encoding="utf-8-sig", newline="") as f:
        writer = csv.writer(f, delimiter=";")
        writer.writerow([
            "ID", "Tema", "Tema Título", "Apartado", "Nº",
            "Pregunta", "Respuesta A", "OK A", "Respuesta B", "OK B",
            "Respuesta C", "OK C", "Válida", "Pág. PDF Unificado"
        ])
        for q in preguntas:
            v = q["valida"]
            writer.writerow([
                q["id"], q["tema"], q["tema_titulo"], q["apartado"], q["num"],
                q["pregunta"],
                q["opciones"]["A"], "OK" if v == "A" else "",
                q["opciones"]["B"], "OK" if v == "B" else "",
                q["opciones"]["C"], "OK" if v == "C" else "",
                v, q["pagina_pdf_unificado"] or ""
            ])

    print(f"Exportadas {len(preguntas)} preguntas a JSON, JS y CSV.")

if __name__ == "__main__":
    main()
