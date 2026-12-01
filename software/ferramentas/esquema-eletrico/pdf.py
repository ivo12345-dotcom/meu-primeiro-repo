# -*- coding: utf-8 -*-
"""Os dois PDF do eletricista, feitos com o Chrome sem janela (a receita que faltava no repositório):

  esquema-eletrico-arlequin.pdf          A3 deitado, uma página: o SVG de gerar.py
  docs/esquema-eletrico-eletricista.pdf  A4, o caderno (docs/esquema-eletrico-eletricista.md + tabela de cabos)

Correr depois de gerar.py: `python software/ferramentas/esquema-eletrico/pdf.py`. Precisa do Chrome e do módulo
`markdown`. O Chrome leva uma pasta de perfil só dele (`--user-data-dir`), senão entrega o trabalho à janela que
estiver aberta e não escreve PDF nenhum.
"""
import io, os, re, shutil, subprocess, sys, tempfile, markdown

RAIZ = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..', '..'))
CHROME = [c for c in (os.environ.get('CHROME'), r'C:\Program Files\Google\Chrome\Application\chrome.exe',
                      r'C:\Program Files (x86)\Google\Chrome\Application\chrome.exe') if c and os.path.exists(c)]
if not CHROME: sys.exit('Chrome não encontrado (ou definir a variável CHROME com o caminho)')

def ler(*p): return io.open(os.path.join(RAIZ, *p), encoding='utf-8').read()

def imprimir(html, destino, tmp):
    fonte = os.path.join(tmp, os.path.basename(destino) + '.html')
    io.open(fonte, 'w', encoding='utf-8').write(html)
    if os.path.exists(destino): os.remove(destino)
    subprocess.run([CHROME[0], '--headless=new', '--disable-gpu', '--no-pdf-header-footer',
                    '--user-data-dir=' + os.path.join(tmp, 'perfil'), '--print-to-pdf=' + destino,
                    'file:///' + fonte.replace('\\', '/')], check=True, timeout=120,
                   stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    if not os.path.exists(destino): sys.exit('o Chrome não escreveu ' + destino)
    print(os.path.relpath(destino, RAIZ), round(os.path.getsize(destino) / 1024), 'kB')

tmp = tempfile.mkdtemp(prefix='esquema-eletrico-')
try:
    # --- A3 deitado: o esquema, com 8 mm de margem (uma impressora não imprime até à borda da folha) ---
    svg = re.sub(r'<svg [^>]*>', '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1587 1123" style="width:404mm;height:280mm;display:block">',
                 ler('esquema-eletrico-arlequin.svg'), 1)
    imprimir('<!doctype html><meta charset="utf-8"><title>esquema-eletrico-arlequin</title>'
             '<style>@page{size:420mm 297mm;margin:8mm}html,body{margin:0;padding:0}</style>' + svg,
             os.path.join(RAIZ, 'esquema-eletrico-arlequin.pdf'), tmp)

    # --- A4: o caderno ---
    md = ler('docs', 'esquema-eletrico-eletricista.md').replace('{{TABELA_CABOS}}', ler('docs', 'esquema-eletrico-tabela-cabos.md').strip())
    corpo = markdown.markdown(md, extensions=['tables', 'sane_lists'])
    imprimir('''<!doctype html><meta charset="utf-8"><title>Arlequin · caderno do eletricista</title>
<style>
@page { size: A4; margin: 13mm 13mm 15mm }
body { font: 10pt/1.4 "Segoe UI", Arial, sans-serif; color: #111; margin: 0 }
h1 { font-size: 17pt; margin: 0 0 10pt } h2 { font-size: 13pt; margin: 14pt 0 5pt; break-after: avoid }
h3 { font-size: 11pt; margin: 10pt 0 4pt; break-after: avoid }
p { margin: 0 0 7pt } ul, ol { margin: 0 0 7pt; padding-left: 16pt } li { margin-bottom: 3pt }
table { border-collapse: collapse; width: 100%; font-size: 9pt; margin: 4pt 0 9pt }
th, td { border: 0.5pt solid #999; padding: 2.5pt 4pt; text-align: left; vertical-align: top }
th { background: #eee } tr { break-inside: avoid }
code { font: 8.5pt Consolas, monospace; background: #f2f2f2; padding: 0 2pt }
</style>''' + corpo, os.path.join(RAIZ, 'docs', 'esquema-eletrico-eletricista.pdf'), tmp)
finally:
    shutil.rmtree(tmp, ignore_errors=True)
