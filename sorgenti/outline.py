# Aggiunge i segnalibri (indice laterale del lettore PDF) a partire dalle pagine trovate da build.js
import json, sys, pypdf
pdf, meta = sys.argv[1], json.load(open(sys.argv[2]))
w = pypdf.PdfWriter(clone_from=pdf)
w.add_outline_item('Indice', meta['toc'] - 1)
for p in meta['parts']:
    par = w.add_outline_item(f"{p['n']}. {p['title']}", meta['pages']['P' + p['n']] - 1)
    for s in p['subs']:
        w.add_outline_item(f"{s['id']} {s['t']}", meta['pages']['S' + s['id']] - 1, parent=par)
w.page_mode = '/UseOutlines'
w.write(pdf)
