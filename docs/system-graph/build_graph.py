#!/usr/bin/env python3
"""Gera docs/system-graph/graph.json a partir dos .md deste diretório e valida cada caminho:linha.

Uso (da raiz do repo):
    python3 docs/system-graph/build_graph.py            # só valida
    python3 docs/system-graph/build_graph.py --write    # valida e grava graph.json
    python3 docs/system-graph/build_graph.py --root <dir>  # valida contra outra árvore (ex: git archive)

Formato lido dos .md:
    | `id` | kind | `caminho:linha` | nota |   (linha de tabela de nós; "—" quando não há arquivo)
    - `from` → `to` (kind)                      (aresta)

Validação: o arquivo existe, a linha existe e o nome do nó aparece a ±1 linha
(nós cujo nome é o próprio arquivo são dispensados). Saída != 0 se houver erro.
"""
import glob
import json
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
args = sys.argv[1:]
write = '--write' in args
root = os.path.abspath(os.path.join(HERE, '..', '..'))
if '--root' in args:
    root = args[args.index('--root') + 1]

NODE = re.compile(r"^\|\s*`([^`]+)`\s*\|\s*([\w-]+)\s*\|\s*(?:`([^`]+)`|—)\s*\|")
EDGE = re.compile(r"^-\s*`([^`]+)`\s*→\s*`([^`]+)`\s*\((\w+)\)")
nodes, edges, errors, warns, cache = {}, [], [], [], {}


def file_lines(path):
    if path not in cache:
        full = os.path.join(root, path)
        cache[path] = open(full, encoding='utf-8').read().split('\n') if os.path.isfile(full) else None
    return cache[path]


def token_for(node_id):
    body = node_id.split(':', 1)[1] if ':' in node_id else node_id
    if node_id.startswith('route:'):
        path = body.split(' ', 1)[1] if ' ' in body else body
        segs = [s for s in path.split('/') if s and not s.startswith(':') and '$' not in s]
        return segs[-1] if segs else None
    if node_id.startswith('table:'):
        return body
    tok = re.split(r'[ (/]', body)[0].replace('.ts', '')
    return tok[:-3] if tok.endswith('Pwa') else tok


for md in sorted(glob.glob(os.path.join(HERE, '*.md'))):
    domain = os.path.basename(md)[:-3]
    domain = 'overview' if domain == 'README' else domain
    for line in open(md, encoding='utf-8'):
        m = NODE.match(line)
        if m:
            node_id, kind, loc = m.groups()
            path, lineno = None, None
            if loc:
                if ':' in loc:
                    path, n = loc.rsplit(':', 1)
                    lineno = int(n) if n.isdigit() else None
                else:
                    path = loc
                fl = file_lines(path)
                if fl is None:
                    errors.append(f'{domain}: {node_id}: arquivo inexistente {path}')
                elif lineno is not None and lineno > len(fl):
                    errors.append(f'{domain}: {node_id}: linha {lineno} > {len(fl)} em {path}')
                elif lineno is not None:
                    tok = token_for(node_id)
                    window = '\n'.join(fl[max(0, lineno - 2):lineno + 1]).lower()
                    if tok and tok.lower() not in window and tok.lower() not in os.path.basename(path).lower():
                        warns.append(f'{domain}: {node_id}: "{tok}" não aparece perto de {path}:{lineno}')
            if node_id in nodes:
                warns.append(f'{domain}: {node_id} já declarado em {nodes[node_id]["domain"]}')
                continue
            nodes[node_id] = {'id': node_id, 'kind': kind, 'path': path, 'line': lineno, 'domain': domain}
            continue
        m = EDGE.match(line)
        if m:
            edges.append({'from': m.group(1), 'to': m.group(2), 'kind': m.group(3), 'domain': domain})

for e in edges:
    for end in ('from', 'to'):
        if e[end] not in nodes:
            errors.append(f"{e['domain']}: aresta para nó não declarado {e[end]}")

seen, unique = set(), []
for e in edges:
    key = (e['from'], e['to'], e['kind'])
    if key not in seen:
        seen.add(key)
        unique.append({'from': e['from'], 'to': e['to'], 'kind': e['kind']})

print(f'nós={len(nodes)} arestas={len(unique)} erros={len(errors)} avisos={len(warns)}')
for x in errors:
    print('ERRO', x)
for x in warns:
    print('AVISO', x)
if write:
    graph = {'nodes': sorted(nodes.values(), key=lambda n: (n['domain'], n['id'])), 'edges': unique}
    with open(os.path.join(HERE, 'graph.json'), 'w', encoding='utf-8') as f:
        json.dump(graph, f, ensure_ascii=False, indent=1)
        f.write('\n')
sys.exit(1 if errors else 0)
