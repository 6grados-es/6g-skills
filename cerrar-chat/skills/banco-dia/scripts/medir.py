#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""medir.py · Banco de horas de 6 Grados (versión 4).

Mide, en este ordenador y sin enviar nada a ningún sitio, cuánto tiempo has trabajado con Claude Code
a partir de los registros que Claude guarda en tu equipo (~/.claude/projects/**/*.jsonl).
SOLO LEE. No abre conexiones. Escribe un único JSON con cifras, títulos de sesión y carpetas:
nunca el texto de tus conversaciones.

Uso:
  python3 medir.py [--dias 35 | --desde AAAA-MM-DD | --desde AAAA-MM-DDTHH:MM] [--salida banco-medida.json] [--hueco 5]
                   [--excluir-ruta TROZO]... [--excluir-palabra REGEX]...
  python3 medir.py entrega --medida banco-medida.json --tareas banco-tareas.json --semana AAAA-MM-DD
                   [--salida banco-envio.json] [--clave 6gh_...] [--informe banco-informe.md] [--si]      (monta el JSON que se manda al banco)

Qué mide (todo por día y hora LOCAL de este ordenador):
  · reloj      minutos en que alguna sesión tuya está en marcha (huecos entre eventos < hueco).
  · presencia  la parte del reloj que cae a menos de <hueco> minutos de un mensaje TUYO. Es «tu tiempo con Claude».
               Si Claude sigue trabajando solo más allá, ese rato no cuenta como tuyo.
  · escribir   el rato que acaba en un mensaje tuyo (el extremo bajo de la banda).
  · reparto    cuando hay varias sesiones a la vez, cada minuto de presencia se reparte a partes iguales
               entre ellas: lo de todas las sesiones de un día suma exactamente la presencia de ese día.
Una sesión es «tuya» si tiene al menos un mensaje escrito por ti; el resto son automáticas (rutinas, agentes).
Por cada sesión tuya, `carpeta_nace` = fecha en que nació su carpeta de trabajo, la de DONDE SE ABRIÓ el chat (primer
commit de git; si no es un repo, fecha de creación de la carpeta; null si no existe o el sistema no la da). Solo ejecuta
`git log` para eso. Quien abre siempre el chat desde la misma carpeta no puede fechar así lo que construyó, por eso:
  · `escritos_nacen` (en la medida) = por cada carpeta de `escritos` (la misma clave de texto), la fecha en que nació
    ESA carpeta: la del primer commit del repo que la contiene o, si no es un repo, la de creación de la carpeta;
    null si ya no existe o no se sabe. Si dos rutas reales caen en la misma clave recortada, la fecha más antigua.
    Sirve para saber si una app o un resultado es nuevo de esta semana. Es solo una fecha por carpeta: ningún texto.
  · `ficheros` (solo en el fichero --detalle, que es LOCAL y no se envía) = los hasta 15 ficheros que más escribió
    la sesión, `[[ruta, veces], ...]` de más a menos (a igualdad, por orden alfabético), con la ruta completa (solo
    `~` en vez de tu carpeta de usuario) para poder abrirlos y contar lo que hay dentro (diapositivas, páginas...).
    No entran ficheros de rutas o palabras excluidas. En el detalle, cada sesión es `{"mensajes": [[hora, arranque]...],
    "ficheros": [[ruta, veces]...]}`.
  · `por_dia` (versión 4, en cada sesión de la medida) = `{"AAAA-MM-DD": {...}}`: lo de ESA sesión en ESE día local, solo
    cifras (nunca texto). Solo salen los días en que la sesión hizo algo (todo a cero no sale). Campos, en este orden:
      presencia_min      lo mismo que `dias` de la sesión, con el reparto entre chats a la vez (sin el corte de 6 s de `dias`).
      reloj_min          minutos en que la sesión estuvo en marcha ese día, con el MISMO reparto (cada minuto en marcha se reparte a
                         partes iguales entre los chats que están en marcha a la vez): sumados todos los chats dan el `reloj_min` del día.
                         No es el `reloj_min` de la sesión entera (ese es el propio, sin repartir).
      escribir_min       el rato de la sesión que acaba en un mensaje tuyo, con el mismo reparto: sumados dan el `escribir_min` del día.
      reloj_propio_min   minutos en que ESTA sesión estuvo en marcha ese día, SIN repartir (dos chats a la vez suman más que el día).
      presencia_propia_min  la presencia de ESTA sesión ese día (sus minutos a menos de <hueco> de un mensaje tuyo), SIN repartir.
      claude_solo_min    max(0, reloj_propio_min − presencia_propia_min) calculado sobre los segundos: Claude trabajando en ESTA
                         sesión sin ti delante. Es de la sesión sola: con chats a la vez, sumados dan más que reloj − presencia del día.
      mensajes           mensajes escritos por ti (los mismos que `mensajes` del día).
      caracteres         suma de caracteres (puntos de código) de lo que escribiste, sin espacios en los extremos de cada mensaje.
      palabras           suma de palabras (`str.split()`, partido por espacios) de lo mismo.
                         Solo cuenta TU texto: no resultados de herramientas, ni mensajes de sistema o «meta», ni comandos con
                         <command-name>, ni lo que pegan los ganchos (<system-reminder>…</system-reminder>, <user-prompt-submit-hook>…).
      primera_hora       «HH:MM» local de tu primer mensaje ese día (null si ese día no escribiste).
      ultima_hora        «HH:MM» local de tu último mensaje ese día (null si no escribiste).
      horas              {"HH": presencia_min} de esa sesión ese día, solo las horas con algo (la suma puede diferir 0,1 de presencia_min por redondeos).
      herramientas       usos de herramientas de Claude ese día.
      agentes            lanzamientos de subagentes (Agent o Task) ese día.
      commits            órdenes `git commit` ese día.
      despliegues        despliegues (vercel --prod, desplegar.sh, publicar-6g.sh) ese día.
      ficheros_escritos  número de ficheros DISTINTOS escritos (Write, Edit, MultiEdit, NotebookEdit) ese día.
                         Estos cinco últimos se cuentan en el día de la respuesta de Claude que los hizo.

Subcomando `entrega`: con la medida (banco-medida.json) y las tareas de una semana ya cerradas (banco-tareas.json) monta,
sin red y sin tocar nada más, el JSON que se manda al banco (banco-envio.json) y enseña por pantalla una tabla para la
persona (nunca la clave). Las cuentas son las de montar.py: el Claude del cliente no hace sumas.
"""
import os, sys, re, json, glob, time, argparse, subprocess, collections, datetime as dt

VERSION = 4
HOME = os.path.expanduser('~')


def args_():
    p = argparse.ArgumentParser(add_help=True, description='Banco de horas: mide el tiempo con Claude Code (solo lee).')
    p.add_argument('--dias', type=int, default=35)
    p.add_argument('--desde', default=None)
    p.add_argument('--salida', default='banco-medida.json')
    p.add_argument('--hueco', type=float, default=5.0, help='minutos')
    p.add_argument('--excluir-ruta', action='append', default=[])
    p.add_argument('--excluir-palabra', action='append', default=[])
    p.add_argument('--detalle', default=None, help='fichero LOCAL con el arranque de cada mensaje tuyo y los ficheros que más escribió cada sesión, para agrupar en tareas; no se envía')
    p.add_argument('--raiz', default=None, help='carpeta de configuración de Claude (por defecto ~/.claude)')
    return p.parse_args()


# ── tiempo local ─────────────────────────────────────────────────────────────────────────────────────────────
def dia_de(t):
    return dt.datetime.fromtimestamp(t).date()


def medianoche_siguiente(t):
    d = dt.datetime.fromtimestamp(t).date() + dt.timedelta(days=1)
    return dt.datetime.combine(d, dt.time(0)).timestamp()


def hora_siguiente(t):
    x = dt.datetime.fromtimestamp(t)
    return t - (x.minute * 60 + x.second + x.microsecond / 1e6) + 3600


def trocear_dias(a, b):
    """[a,b] partido por medianoches locales -> (fecha, a, b)."""
    while a < b:
        e = min(b, medianoche_siguiente(a))
        if e <= a:
            e = b
        yield dia_de(a), a, e
        a = e


# ── intervalos ───────────────────────────────────────────────────────────────────────────────────────────────
def fundir(iv):
    iv = sorted(iv)
    out = []
    for a, b in iv:
        if out and a <= out[-1][1]:
            if b > out[-1][1]:
                out[-1][1] = b
        else:
            out.append([a, b])
    return out


def cruzar(A, B):
    out = []
    i = j = 0
    while i < len(A) and j < len(B):
        a = max(A[i][0], B[j][0])
        b = min(A[i][1], B[j][1])
        if a < b:
            out.append([a, b])
        if A[i][1] < B[j][1]:
            i += 1
        else:
            j += 1
    return out


def largo(iv):
    return sum(b - a for a, b in iv)


# ── lectura de los registros ─────────────────────────────────────────────────────────────────────────────────
SISTEMA = ('<command-name>', '<command-message>', '[Request interrupted', '<bash-input', '<bash-stdout',
           '<local-command', '<task-notification', '<system-reminder', 'Caveat:', '<user-prompt-submit-hook',
           '<side-sessions-event', '<ci-monitor-event')
ESCRIBEN = {'Write', 'Edit', 'MultiEdit', 'NotebookEdit'}
RX_COMMIT = re.compile(r'\bgit\b[^|;&\n]*\bcommit\b')
RX_DEPLOY = re.compile(r'\bvercel\b[^|;&\n]*(--prod|\bdeploy\b)|desplegar\.sh|publicar-6g\.sh')
INTERACTIVAS = ('cli', 'claude-vscode', 'claude-jetbrains')
# Claves y contraseñas pegadas en un chat: nunca salen, ni siquiera al detalle local.
RX_CLAVE = re.compile(r'(?<![A-Za-z0-9])(?:gsk_|sk-|sk_|pk_|rk_|ghp_|gho_|ghs_|github_pat_|xox[abp]-|AKIA|AIza|ya29\.|eyJ|sbp_|vercel_|6gh_)[A-Za-z0-9_\-\.=]{8,}'
                      r'|(?<![A-Za-z0-9/])(?=[A-Za-z0-9_\-+/=]*\d)(?=[A-Za-z0-9_\-+/=]*[a-z])(?=[A-Za-z0-9_\-+/=]*[A-Z])[A-Za-z0-9_\-+=]{28,}'
                      r'|(?i:contrase[ñn]a|password)\s*(?:(?:a|es|=|:)\s*)?["«“\'][^"»”\']{3,}["»”\']'
                      r'|(?i:contrase[ñn]a|password|clave|token|secret|api[ _-]?key)\s*(?:es|=|:)\s*\S+'
                      r'|(?<!\S)(?=\S*[A-Za-z])(?=\S*\d)(?=\S*[@#$%&*^+])[^\s/]{8,}(?!\S)')


def frase(txt):
    return RX_CLAVE.sub('[clave oculta]', ' '.join(txt.split())[:200])[:140]


def texto_de(c):
    if isinstance(c, str):
        return c
    if isinstance(c, list):
        return ' '.join(b.get('text', '') for b in c if isinstance(b, dict) and b.get('type') == 'text')
    return ''


# Lo que escribió la persona en un mensaje (para contar caracteres y palabras, nunca para guardarlo): como texto_de, pero sin los
# bloques de texto de sistema (los que pega un gancho) ni los <system-reminder>…</system-reminder> pegados dentro del texto.
RX_HOOK = re.compile(r'<(system-reminder|user-prompt-submit-hook)>.*?</\1>', re.S)


def texto_persona(c):
    s = ''
    if isinstance(c, str):
        s = c
    elif isinstance(c, list):
        partes = []
        for b in c:
            if isinstance(b, dict) and b.get('type') == 'text':
                x = b.get('text', '')
                x = x if isinstance(x, str) else str(x)
                if not x.lstrip().startswith(SISTEMA):
                    partes.append(x)
        s = ' '.join(partes)
    return RX_HOOK.sub('', s).strip()


def clase_origen(o):
    return o.get('kind') if isinstance(o, dict) else o


def corta(ruta, niveles=4):
    r = (ruta or '').replace('\\', '/')
    h = HOME.replace('\\', '/')
    if r.startswith(h):
        r = '~' + r[len(h):]
    r = r.split('/.claude/worktrees/')[0]
    return '/'.join(r.split('/')[:niveles + 1])


def con_tilde(ruta):
    """Ruta completa para poder abrirla: solo cambia la carpeta de usuario por `~` (sin recortar niveles)."""
    r = str(ruta)
    rn = r.replace('\\', '/')
    hn = HOME.replace('\\', '/')
    if rn == hn or rn.startswith(hn + '/'):
        return '~' + rn[len(hn):]
    return r


def nueva():
    return dict(ev=[], hum=[], ent=None, cwd=None, titulo=None, privada=False, msgs=collections.Counter(),
                resp=set(), tools=0, frases=[], skills=collections.Counter(), agentes=0, escritos=collections.Counter(),
                escritos_reales={}, ficheros=collections.Counter(), commits=0, despliegues=0, sin_origen=[], con_origen=False, pd={})


def reg_dia(s, dia):
    """Lo de cada día de una sesión (para `por_dia`): usos de herramientas y lo que escribió la persona."""
    r = s['pd'].get(dia)
    if r is None:
        r = s['pd'][dia] = dict(tools=0, agentes=0, commits=0, desp=0, ficheros=set(), car=0, pal=0, primera=None, ultima=None)
    return r


def anota_mensaje(s, dia, t, car, pal):
    """Un mensaje escrito por la persona: lo cuenta en `msgs` y en su día."""
    s['msgs'][dia] += 1
    r = reg_dia(s, dia)
    r['car'] += car
    r['pal'] += pal
    if r['primera'] is None or t < r['primera']:
        r['primera'] = t
    if r['ultima'] is None or t > r['ultima']:
        r['ultima'] = t


def leer(raiz, t0, rutas_fuera, rx_fuera):
    S = {}
    vistos = set()
    n_fich = n_lin = rotas = bytes_ = 0
    ficheros = []
    for r, _, fs in os.walk(os.path.join(raiz, 'projects')):
        for f in fs:
            if f.endswith('.jsonl') and f != 'journal.jsonl' and '.superseded-' not in f:
                p = os.path.join(r, f)
                try:
                    st = os.stat(p)
                except OSError:
                    continue
                if st.st_mtime >= t0:
                    ficheros.append((p, st.st_size))
    base = os.path.join(raiz, 'projects')

    def priv(txt):
        if not txt:
            return False
        low = txt.lower().replace('\\', '/')
        if any(x in low for x in rutas_fuera):
            return True
        return bool(rx_fuera and rx_fuera.search(txt))

    for p, sz in ficheros:
        rel = os.path.relpath(p, base).split(os.sep)
        sub = len(rel) > 2
        sid = rel[1] if sub else rel[-1][:-6]
        s = S.setdefault(sid, nueva())
        n_fich += 1
        bytes_ += sz
        try:
            fh = open(p, 'rb')
        except OSError:
            continue
        with fh:
            for l in fh:
                if l.startswith(b'{"type":"'):
                    cab = l[9:30]
                    if cab.startswith(b'custom-title"') or cab.startswith(b'ai-title"'):
                        try:
                            d = json.loads(l)
                        except ValueError:
                            continue
                        t_ = d.get('customTitle') or d.get('aiTitle') or d.get('title')
                        if t_ and (cab.startswith(b'custom') or not s['titulo']):
                            s['titulo'] = str(t_)
                        continue
                    if not (cab.startswith(b'user"') or cab.startswith(b'assistant"') or cab.startswith(b'system"')):
                        continue
                elif not l.startswith(b'{"parentUuid"'):
                    if len(l) > 200000 or not l.startswith(b'{'):
                        continue
                if b'"attachment":' in l[:240] and b'queued_command' not in l[:4000]:
                    continue
                try:
                    d = json.loads(l)
                except ValueError:
                    rotas += 1
                    continue
                n_lin += 1
                typ = d.get('type')
                ts = d.get('timestamp')
                if not ts or typ not in ('user', 'assistant', 'system', 'attachment'):
                    continue
                try:
                    t = dt.datetime.fromisoformat(ts.replace('Z', '+00:00')).timestamp()
                except ValueError:
                    continue
                if t < t0:
                    continue
                u = d.get('uuid')
                if u:
                    if u in vistos:
                        continue
                    vistos.add(u)
                s['ent'] = s['ent'] or d.get('entrypoint')
                if not s['cwd'] and d.get('cwd'):
                    s['cwd'] = d.get('cwd')
                    if priv(s['cwd']):
                        s['privada'] = True
                humano = False
                dia = dia_de(t)
                car = pal = 0  # lo escrito por la persona en este mensaje (solo cifras)
                if typ == 'user':
                    m = d.get('message') or {}
                    c = m.get('content')
                    es_res = isinstance(c, list) and c and isinstance(c[0], dict) and c[0].get('type') == 'tool_result'
                    if not (es_res or sub or d.get('isSidechain') or d.get('isMeta') or d.get('isCompactSummary')):
                        txt = texto_de(c)
                        if not txt.lstrip()[:40].startswith(SISTEMA) and txt.strip():
                            org = clase_origen(d.get('origin'))
                            if 'origin' in d:
                                s['con_origen'] = True
                            if org == 'human' or org is None:
                                tp = texto_persona(c)
                                car, pal = len(tp), len(tp.split())
                            if org == 'human':
                                humano = True
                            elif org is None:
                                s['sin_origen'].append((t, dia, car, pal))
                            if (humano or org is None) and priv(txt):
                                s['privada'] = True
                            if humano or org is None:
                                s['frases'].append((t, frase(txt)))
                elif typ == 'assistant':
                    m = d.get('message') or {}
                    if m.get('model') and m.get('model') != '<synthetic>':
                        s['resp'].add(m.get('id') or u)
                    rd = None  # lo de este día en la sesión, solo si hay herramientas
                    for b in (m.get('content') or []):
                        if isinstance(b, dict) and b.get('type') == 'tool_use':
                            nm = b.get('name') or '?'
                            inp = b.get('input') or {}
                            s['tools'] += 1
                            if rd is None:
                                rd = reg_dia(s, dia)
                            rd['tools'] += 1
                            fp = inp.get('file_path') or inp.get('path') or inp.get('notebook_path') or ''
                            if nm == 'Skill':
                                s['skills'][str(inp.get('skill'))] += 1
                            elif nm in ('Agent', 'Task'):
                                s['agentes'] += 1
                                rd['agentes'] += 1
                            elif nm in ESCRIBEN and fp:
                                rd['ficheros'].add(str(fp))
                                d_real = os.path.dirname(str(fp))
                                k_corta = corta(d_real, 5)
                                s['escritos'][k_corta] += 1
                                s['escritos_reales'].setdefault(k_corta, set()).add(d_real)
                                if not priv(str(fp)):
                                    s['ficheros'][con_tilde(fp)] += 1
                            elif nm == 'Bash':
                                cm = str(inp.get('command') or '')
                                s['commits'] += bool(RX_COMMIT.search(cm))
                                s['despliegues'] += bool(RX_DEPLOY.search(cm))
                                rd['commits'] += bool(RX_COMMIT.search(cm))
                                rd['desp'] += bool(RX_DEPLOY.search(cm))
                                if any(x in cm.lower() for x in rutas_fuera):
                                    s['privada'] = True
                            if fp and any(x in str(fp).lower().replace('\\', '/') for x in rutas_fuera):
                                s['privada'] = True
                elif typ == 'attachment':
                    a = d.get('attachment') or {}
                    if not sub and a.get('commandMode') == 'prompt' and clase_origen(a.get('origin')) == 'human':
                        humano = True
                        s['con_origen'] = True
                        if priv(json.dumps(a, ensure_ascii=False)[:4000]):
                            s['privada'] = True
                        s['frases'].append((t, frase(texto_de(a.get('prompt')))))
                        tp = texto_persona(a.get('prompt'))
                        car, pal = len(tp), len(tp.split())
                    else:
                        continue
                if humano:
                    s['hum'].append(t)
                    anota_mensaje(s, dia, t, car, pal)
                s['ev'].append((t, 'U' if humano else 'C'))
    # sesiones de terminal o editor (no marcan el origen): el texto sin marca es del usuario
    for s in S.values():
        if not s['hum'] and not s['con_origen'] and s['ent'] in INTERACTIVAS and s['sin_origen']:
            marcas = {x[0] for x in s['sin_origen']}
            for t, dia, car, pal in s['sin_origen']:
                s['hum'].append(t)
                anota_mensaje(s, dia, t, car, pal)
            s['ev'] = [(t, 'U' if t in marcas else k) for t, k in s['ev']]
        if priv(s['titulo'] or ''):
            s['privada'] = True
    return S, dict(ficheros=n_fich, gb=round(bytes_ / 1e9, 2), lineas=n_lin, rotas=rotas)


def escritorio():
    """Metadatos de la app de escritorio (título y resumen de cada sesión), si existen."""
    bases = [os.path.join(HOME, 'Library', 'Application Support', 'Claude'),
             os.path.join(os.environ.get('APPDATA', ''), 'Claude'), os.path.join(HOME, '.config', 'Claude')]
    out = {}
    for b in bases:
        if not b or not os.path.isdir(b):
            continue
        for f in glob.glob(os.path.join(b, 'claude-code-sessions', '*', '*', 'local_*.json')):
            try:
                d = json.load(open(f, encoding='utf-8'))
            except Exception:
                continue
            pts = d.get('postTurnSummary') or {}
            info = dict(titulo=d.get('title'), resumen=pts.get('status_detail') or (d.get('turnWrapUp') or {}).get('description'),
                        programada=bool(d.get('scheduledTaskId')))
            for i in [d.get('cliSessionId')] + list(d.get('priorCliSessionIds') or []):
                if i and (i not in out or info.get('resumen')):
                    out[i] = info
    return out


# ── cuándo nació la carpeta de trabajo ───────────────────────────────────────────────────────────────────────
# Fecha del primer commit (git) o, si no es un repo o git falla, la de creación de la carpeta; None si no existe
# o el sistema no da la fecha. Una sola consulta por carpeta distinta (caché). Solo se guarda la fecha.
_ENV_GIT = {k: v for k, v in os.environ.items() if k not in ('GIT_DIR', 'GIT_WORK_TREE', 'GIT_INDEX_FILE')}
_ENV_GIT.update(GIT_TERMINAL_PROMPT='0', GIT_OPTIONAL_LOCKS='0')
_RX_WORKTREE = re.compile(r'[\\/]\.claude[\\/]worktrees[\\/]')
_NACE = {}


def _nace_git(c):
    try:
        p = subprocess.run(['git', '-C', c, 'log', '--max-parents=0', '--format=%as', 'HEAD'], capture_output=True, text=True,
                           timeout=3, stdin=subprocess.DEVNULL, env=_ENV_GIT)
    except Exception:
        return None
    if p.returncode != 0:
        return None
    f = [x for x in p.stdout.split() if re.fullmatch(r'[0-9]{4}-[0-9]{2}-[0-9]{2}', x)]
    return min(f) if f else None


def _nace_dir(c):
    try:
        b = getattr(os.stat(c), 'st_birthtime', None)
    except OSError:
        return None
    return dia_de(b).isoformat() if b else None


def carpeta_nace(cwd):
    if not isinstance(cwd, str) or not cwd:
        return None
    c = _RX_WORKTREE.split(cwd)[0]
    if not c:
        return None
    if c in _NACE:
        return _NACE[c]
    r = None
    if os.path.isdir(c):
        r = _nace_git(c)
        if r is None:
            r = _nace_dir(c)
    _NACE[c] = r
    return r


# ── cuentas ──────────────────────────────────────────────────────────────────────────────────────────────────
def medir_sesion(s, gap):
    ev = sorted(s['ev'])
    reloj = fundir([(a[0], b[0]) for a, b in zip(ev, ev[1:]) if b[0] - a[0] < gap])
    vent = fundir([(t - gap, t + gap) for t in s['hum']])
    pres = cruzar(reloj, vent)
    escr = sum(b[0] - a[0] for a, b in zip(ev, ev[1:]) if b[1] == 'U' and b[0] - a[0] < gap)
    return reloj, pres, escr, ev


def repartir(pres_por_sesion, horas_ses=None):
    """Barrido: cada tramo con k sesiones presentes da tramo/k a cada una. Devuelve por sesión y día, por día y hora.
    Si se pasa `horas_ses` (dict), se llena además con lo de cada sesión por día y hora: sid -> día -> 24 segundos."""
    marcas = []
    for sid, iv in pres_por_sesion.items():
        for a, b in iv:
            marcas.append((a, 1, sid))
            marcas.append((b, 0, sid))
    marcas.sort(key=lambda x: (x[0], x[1]))
    por_sesion = collections.defaultdict(lambda: collections.Counter())
    por_dia = collections.Counter()
    por_hora = collections.defaultdict(lambda: [0.0] * 24)
    pico = collections.Counter()
    activas = set()
    prev = None
    for t, abre, sid in marcas:
        if prev is not None and activas and t > prev:
            k = len(activas)
            for dia, a, b in trocear_dias(prev, t):
                por_dia[dia] += b - a
                pico[dia] = max(pico[dia], k)
                for x in activas:
                    por_sesion[x][dia] += (b - a) / k
                while a < b:
                    e = min(b, hora_siguiente(a))
                    if e <= a:
                        e = b
                    hh = dt.datetime.fromtimestamp(a).hour
                    por_hora[dia][hh] += e - a
                    if horas_ses is not None:
                        for x in activas:
                            horas_ses.setdefault(x, {}).setdefault(dia, [0.0] * 24)[hh] += (e - a) / k
                    a = e
        if abre:
            activas.add(sid)
        else:
            activas.discard(sid)
        prev = t
    return por_sesion, por_dia, por_hora, pico


def por_dias(iv):
    """Segundos de unos intervalos (disjuntos y ordenados) en cada día local."""
    o = {}
    for a, b in iv:
        for dia, x, y in trocear_dias(a, b):
            o[dia] = o.get(dia, 0) + (y - x)
    return o


def con_largo(iv):
    """Sin los ratos de largo cero (dos eventos a la vez): en el barrido de `repartir` un rato que abre y cierra en el mismo instante
    dejaría la sesión «presente» para siempre."""
    return [x for x in iv if x[1] > x[0]]


def escribir_sesion(ev, gap):
    """Los ratos de cada sesión que acaban en un mensaje de la persona (fundidos): lo que se reparte para `escribir_min` de `por_dia`."""
    return con_largo(fundir([(p[0], q[0]) for p, q in zip(ev, ev[1:]) if q[1] == 'U' and q[0] - p[0] < gap]))


def por_dia_sesion(s, reloj_d, escr_d, ps, hs, reloj_p, pres_p):
    """`por_dia` de una sesión: lo suyo en cada día local (solo cifras). `reloj_d`, `escr_d` y `ps` son su reloj, su escribir y su
    presencia por día (segundos), los tres repartidos entre los chats a la vez como la presencia; `hs` su presencia repartida por
    día y hora (segundos; dict o None); `reloj_p` y `pres_p` su reloj y su presencia por día SIN repartir (segundos)."""
    m1 = lambda seg: round(seg / 60, 1)
    dias = set(s['pd']) | set(s['msgs']) | set(ps) | set(reloj_d) | set(escr_d) | set(reloj_p) | set(pres_p)
    hhmm = lambda t: dt.datetime.fromtimestamp(t).strftime('%H:%M')
    out = {}
    for dia in sorted(dias):
        r = s['pd'].get(dia)
        pres = ps.get(dia, 0)
        rel = reloj_d.get(dia, 0)
        rel_p = reloj_p.get(dia, 0)
        pres_pr = pres_p.get(dia, 0)
        horas = {}
        hd = hs.get(dia) if hs else None
        if hd:
            for h in range(24):
                v = m1(hd[h])
                if v > 0:
                    horas['%02d' % h] = v
        e = dict(
            presencia_min=m1(pres), reloj_min=m1(rel), escribir_min=m1(escr_d.get(dia, 0)), reloj_propio_min=m1(rel_p),
            presencia_propia_min=m1(pres_pr), claude_solo_min=m1(max(0, rel_p - pres_pr)),
            mensajes=s['msgs'].get(dia, 0), caracteres=r['car'] if r else 0, palabras=r['pal'] if r else 0,
            primera_hora=hhmm(r['primera']) if r and r['primera'] is not None else None,
            ultima_hora=hhmm(r['ultima']) if r and r['ultima'] is not None else None,
            horas=horas, herramientas=r['tools'] if r else 0, agentes=r['agentes'] if r else 0, commits=r['commits'] if r else 0,
            despliegues=r['desp'] if r else 0, ficheros_escritos=len(r['ficheros']) if r else 0)
        if not any(e[k] for k in ('presencia_min', 'reloj_min', 'escribir_min', 'reloj_propio_min', 'presencia_propia_min', 'claude_solo_min',
                                  'mensajes', 'herramientas', 'agentes', 'commits', 'despliegues', 'ficheros_escritos')):
            continue
        out[dia.isoformat()] = e
    return out


def main():
    a = args_()
    w0 = time.time()
    raiz = a.raiz or os.environ.get('CLAUDE_CONFIG_DIR') or os.path.join(HOME, '.claude')
    hoy = dt.date.today()
    # «--desde» con hora (2026-11-26T09:59): se cuenta solo lo hecho desde ese momento (la última medición).
    con_hora = re.fullmatch(r'([0-9]{4}-[0-9]{2}-[0-9]{2})T([01][0-9]|2[0-3]):([0-5][0-9])', a.desde or '')
    desde = dt.date.fromisoformat(con_hora.group(1) if con_hora else a.desde) if a.desde else hoy - dt.timedelta(days=a.dias - 1)
    t0 = dt.datetime.combine(desde, dt.time(int(con_hora.group(2)), int(con_hora.group(3))) if con_hora else dt.time(0)).timestamp()
    gap = a.hueco * 60
    rutas_fuera = [x.lower().replace('\\', '/') for x in a.excluir_ruta if x]
    rx_fuera = re.compile('|'.join('(?:%s)' % x for x in a.excluir_palabra), re.I) if a.excluir_palabra else None

    if not os.path.isdir(os.path.join(raiz, 'projects')):
        json.dump(dict(version=VERSION, ok=False, motivo='sin_registros', raiz=raiz), open(a.salida, 'w', encoding='utf-8'), ensure_ascii=False)
        print('No hay registros de Claude Code en', raiz, '-> no se puede medir; usa el método de memoria.')
        return 2
    S, lect = leer(raiz, t0, rutas_fuera, rx_fuera)
    meta = escritorio()
    for sid, s in S.items():
        m = meta.get(sid) or {}
        if not s['titulo'] and m.get('titulo'):
            s['titulo'] = m['titulo']
        s['resumen'] = m.get('resumen')
        s['programada'] = bool(m.get('programada'))
        txt = ' '.join(x for x in (s['titulo'], s['resumen']) if x)
        if txt and (any(x in txt.lower() for x in rutas_fuera) or (rx_fuera and rx_fuera.search(txt))):
            s['privada'] = True

    descartadas = sum(1 for s in S.values() if s['privada'] and s['hum'])
    tuyas = {sid: s for sid, s in S.items() if s['hum'] and not s['privada']}
    autos = {sid: s for sid, s in S.items() if not s['hum'] and not s['privada'] and s['ev']}

    med = {sid: medir_sesion(s, gap) for sid, s in tuyas.items()}
    horas_ses = {}
    por_sesion, por_dia, por_hora, pico = repartir({sid: m[1] for sid, m in med.items()}, horas_ses)
    # reloj y escribir de cada sesión, repartidos entre los chats a la vez igual que la presencia (para `por_dia`)
    reloj_ses = repartir({sid: con_largo(m[0]) for sid, m in med.items()})[0]
    escr_ses = repartir({sid: escribir_sesion(m[3], gap) for sid, m in med.items()})[0]

    reloj_dia = collections.Counter()
    for dia, x, y in (z for iv in [fundir([p for m in med.values() for p in m[0]])] for i in iv for z in trocear_dias(i[0], i[1])):
        reloj_dia[dia] += y - x
    # ratos que acaban en un mensaje tuyo, fundidos entre sesiones para no contar dos veces los chats en paralelo
    escr_iv = []
    for sid in tuyas:
        ev = med[sid][3]
        escr_iv += [(p[0], q[0]) for p, q in zip(ev, ev[1:]) if q[1] == 'U' and q[0] - p[0] < gap]
    escr_dia = collections.Counter()
    for i in fundir(escr_iv):
        for dia, x, y in trocear_dias(i[0], i[1]):
            escr_dia[dia] += y - x
    banda = {}
    for g in (2, 15):
        _, pd, _, _ = repartir({sid: medir_sesion(s, g * 60)[1] for sid, s in tuyas.items()})
        banda[g] = pd

    m1 = lambda seg: round(seg / 60, 1)
    dias = []
    d = desde
    while d <= hoy:
        ses = [sid for sid in tuyas if por_sesion[sid].get(d, 0) > 0]
        dias.append(dict(
            fecha=d.isoformat(), presencia_min=m1(por_dia[d]), reloj_min=m1(reloj_dia[d]), escribir_min=m1(escr_dia[d]),
            presencia_hueco2_min=m1(banda[2][d]), presencia_hueco15_min=m1(banda[15][d]),
            sesiones=len(ses), mensajes=sum(s['msgs'][d] for s in tuyas.values()), pico_paralelo=pico[d],
            automaticas=sum(1 for s in autos.values() if s['ev'] and any(dia_de(t) == d for t, _ in (s['ev'][0], s['ev'][-1]))),
            horas=[m1(x) for x in por_hora[d]] if d in por_hora else [0] * 24))
        d += dt.timedelta(days=1)

    sesiones = []
    for sid, s in tuyas.items():
        ev = med[sid][3]
        tot = sum(por_sesion[sid].values())
        escr4 = [[k, v] for k, v in s['escritos'].most_common(4)]
        nacen = {}
        for k, _ in escr4:
            fechas = [f for f in (carpeta_nace(d) for d in s['escritos_reales'][k]) if f]
            nacen[k] = min(fechas) if fechas else None
        sesiones.append(dict(
            id=sid[:8], titulo=s['titulo'], carpeta=corta(s['cwd']), carpeta_nace=carpeta_nace(s['cwd']), entrada=s['ent'],
            inicio=dt.datetime.fromtimestamp(ev[0][0]).isoformat(timespec='minutes'),
            fin=dt.datetime.fromtimestamp(ev[-1][0]).isoformat(timespec='minutes'),
            mensajes=sum(s['msgs'].values()), respuestas=len(s['resp']), herramientas=s['tools'],
            presencia_min=m1(tot), reloj_min=m1(largo(med[sid][0])),
            dias={k.isoformat(): m1(v) for k, v in sorted(por_sesion[sid].items()) if v >= 6},
            skills=[k for k, _ in s['skills'].most_common(5)], agentes=s['agentes'],
            escritos=escr4, escritos_nacen=nacen, commits=s['commits'],
            despliegues=s['despliegues'], resumen=(s['resumen'] or '')[:220] or None,
            por_dia=por_dia_sesion(s, reloj_ses[sid], escr_ses[sid], por_sesion[sid], horas_ses.get(sid),
                                   por_dias(med[sid][0]), por_dias(med[sid][1]))))
    sesiones.sort(key=lambda x: x['inicio'])

    grupos = collections.defaultdict(lambda: [0, 0.0, set(), collections.Counter()])
    for s in autos.values():
        ev = sorted(s['ev'])
        k = ((s['titulo'] or 'sin título')[:60], corta(s['cwd'], 3), s.get('programada', False))
        g = grupos[k]
        g[0] += 1
        g[1] += largo(fundir([(x[0], y[0]) for x, y in zip(ev, ev[1:]) if y[0] - x[0] < gap]))
        g[2].add(dia_de(ev[0][0]).isoformat())
        # Cuántas veces arrancó cada día: así se cuentan los usos de una rutina o un trabajo automático en la semana que se manda.
        g[3][dia_de(ev[0][0]).isoformat()] += 1
    automaticas = [dict(titulo=k[0], carpeta=k[1], programada=k[2], veces=v[0], reloj_min=m1(v[1]), dias=len(v[2]),
                        por_dia=dict(sorted(v[3].items())))
                   for k, v in sorted(grupos.items(), key=lambda kv: -kv[1][0])[:40]]

    sal = dict(
        version=VERSION, ok=True, generado=dt.datetime.now().isoformat(timespec='seconds'),
        zona=time.tzname[0], desde=desde.isoformat(), **(dict(desde_hora=a.desde) if con_hora else {}), hasta=hoy.isoformat(), hueco_min=a.hueco, lectura=lect,
        sesiones_tuyas=len(tuyas), sesiones_automaticas=len(autos), descartadas_privadas=descartadas,
        totales=dict(presencia_min=m1(sum(por_dia.values())), reloj_min=m1(sum(reloj_dia.values())),
                     escribir_min=m1(sum(escr_dia.values())), mensajes=sum(sum(s['msgs'].values()) for s in tuyas.values())),
        dias=dias, sesiones=sesiones, automaticas=automaticas, segundos=round(time.time() - w0, 1))
    with open(a.salida, 'w', encoding='utf-8') as fh:
        json.dump(sal, fh, ensure_ascii=False, indent=1)
    if a.detalle:
        det = {sid[:8]: dict(mensajes=[[dt.datetime.fromtimestamp(t).isoformat(timespec='minutes'), f] for t, f in sorted(s['frases']) if f],
                             ficheros=[[r, n] for r, n in sorted(s['ficheros'].items(), key=lambda kv: (-kv[1], kv[0]))[:15]])
               for sid, s in tuyas.items()}
        with open(a.detalle, 'w', encoding='utf-8') as fh:
            json.dump(det, fh, ensure_ascii=False)
    h = lambda mn: '%d h %02d' % (mn // 60, mn % 60)
    print('Banco de horas · medida de %s a %s (%d ficheros, %.1f GB, %.0f s)' % (a.desde if con_hora else desde, hoy, lect['ficheros'], lect['gb'], time.time() - w0))
    print('Sesiones tuyas: %d · automáticas: %d · descartadas por privadas: %d' % (len(tuyas), len(autos), descartadas))
    print('Presencia: %s · reloj: %s · escribiendo: %s' % (h(sal['totales']['presencia_min']), h(sal['totales']['reloj_min']), h(sal['totales']['escribir_min'])))
    print('Guardado en', os.path.abspath(a.salida))
    return 0


# ── entrega: monta el JSON que se manda al banco (sin red, sin tocar nada más) ───────────────────────────────────
DIAS_SEMANA = ('lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo')
CLASES = ('ya', 'nuevo', 'puesta')
CAMPOS_DIA = ('fecha', 'presencia_min', 'reloj_min', 'escribir_min', 'sesiones', 'mensajes', 'pico_paralelo', 'automaticas', 'horas')


def es_num(v):
    return isinstance(v, (int, float)) and not isinstance(v, bool)


def hm(m):
    m = int(round(m))
    return '%d h %02d' % (m // 60, m % 60)


def fallo(errores):
    sys.stderr.write('medir entrega: no se puede montar el envío (%d %s). No se ha escrito nada.\n' % (len(errores), 'problema' if len(errores) == 1 else 'problemas'))
    for e in errores:
        sys.stderr.write('  · %s\n' % e)
    return 1


def entrega(argv):
    ap = argparse.ArgumentParser(prog='medir.py entrega', description='Monta el JSON que se manda al banco: solo lee la medida y las tareas, no usa la red.')
    ap.add_argument('--medida', required=True, help='banco-medida.json que escribió la medida')
    ap.add_argument('--tareas', required=True, help='banco-tareas.json con las tareas de la semana')
    ap.add_argument('--semana', default=None, help='lunes de la semana, AAAA-MM-DD (tiene que haber terminado)')
    ap.add_argument('--salida', default=None)
    ap.add_argument('--clave', default=None, help='clave del banco: solo va al fichero, nunca a pantalla')
    ap.add_argument('--informe', default=None, help='banco-informe.md con el informe completo de la semana (texto)')
    ap.add_argument('--si', action='store_true', help='el cliente ha aprobado el envío')
    ap.add_argument('--vista', action='store_true', help='solo enseña todo lo medido (para la sesión): no escribe ni prepara ningún envío')
    a = ap.parse_args(argv)
    # --vista: lo hecho desde la última medición, para la sesión. Solo se imprime; lo que se guarda es la semana cerrada de --semana.
    if a.vista:
        sobra = [f for f, v in (('--semana', a.semana), ('--salida', a.salida), ('--clave', a.clave), ('--informe', a.informe), ('--si', a.si or None)) if v is not None]
        if sobra:
            ap.error('--vista solo enseña: no admite %s' % ', '.join(sobra))
    elif a.semana is None:
        ap.error('the following arguments are required: --semana')
    if a.salida is None:
        a.salida = 'banco-envio.json'
    errores = []

    def lee(ruta, que):
        try:
            with open(ruta, encoding='utf-8') as fh:
                return json.load(fh)
        except (OSError, ValueError):
            errores.append('No se puede leer %s «%s» (no existe o no es un JSON válido).' % (que, ruta))
            return None

    M = lee(a.medida, 'la medida')
    T = lee(a.tareas, 'las tareas')
    # El informe completo (texto que escribe Claude): va tal cual en el envío, el servidor lo limpia.
    informe = None
    if a.informe:
        try:
            with open(a.informe, encoding='utf-8-sig') as fh:
                informe = fh.read().strip()
            if not informe:
                errores.append('El informe «%s» está vacío.' % a.informe)
        except OSError:
            errores.append('No se puede leer el informe «%s» (no existe).' % a.informe)
    hoy = dt.date.today()
    lun = None
    if a.vista:
        if M is not None:
            try:
                d0, d1 = M['desde'], M['hasta']
                if not all(re.fullmatch(r'[0-9]{4}-[0-9]{2}-[0-9]{2}', x) for x in (d0, d1)):
                    raise ValueError
                lun, dom = dt.date.fromisoformat(d0), dt.date.fromisoformat(d1)
                if not lun <= dom <= hoy:
                    raise ValueError
            except (KeyError, TypeError, ValueError):
                lun = None
                errores.append('La medida no dice bien desde qué día y hasta qué día va.')
    elif re.fullmatch(r'[0-9]{4}-[0-9]{2}-[0-9]{2}', a.semana):
        try:
            lun = dt.date.fromisoformat(a.semana)
        except ValueError:
            pass
    if a.vista:
        pass  # nada de lunes ni de semana terminada: vale cualquier tramo
    elif lun is None:
        errores.append('--semana «%s» no es una fecha AAAA-MM-DD.' % a.semana)
    else:
        dom = lun + dt.timedelta(days=6)
        if lun.weekday() != 0:
            errores.append('--semana %s es %s: tiene que ser el lunes de la semana.' % (a.semana, DIAS_SEMANA[lun.weekday()]))
        if dom >= hoy:
            errores.append('La semana del %s al %s no ha terminado todavía (hoy es %s).' % (lun, dom, hoy))
    if M is not None:
        ok = (isinstance(M, dict) and isinstance(M.get('sesiones'), list) and isinstance(M.get('dias'), list)
              and all(isinstance(x, dict) and isinstance(x.get('id'), str) and isinstance(x.get('dias'), dict) and es_num(x.get('presencia_min'))
                      and all(es_num(v) for v in x['dias'].values()) for x in M['sesiones'])
              and all(isinstance(x, dict) and all(k in x for k in CAMPOS_DIA) and es_num(x['presencia_min']) for x in M['dias']))
        if not ok:
            errores.append('La medida no tiene el formato que escribe medir (sesiones con id, dias y presencia_min; dias con fecha, presencia_min y demás).')
            M = None
    if T is not None:
        if not (isinstance(T, dict) and isinstance(T.get('tareas'), list)):
            errores.append('Las tareas no tienen el formato esperado (falta la lista «tareas»).')
            T = None
        elif T.get('sistemas') is not None and not (isinstance(T.get('sistemas'), list) and all(isinstance(x, dict) and isinstance(x.get('nombre'), str) for x in T['sistemas'])):
            # Los sistemas (apps, automatizaciones, skills, rutinas) y sus usos de la semana: van tal cual, las cuentas las hace el servidor.
            errores.append('«sistemas» tiene que ser una lista de sistemas, cada uno con su «nombre».')
        elif a.vista:
            # Las tareas de la semana cerrada no valen aquí: sus partes son de otros días.
            if lun is not None and M is not None and T.get('desde') != (M.get('desde_hora') or lun.isoformat()):
                errores.append('Las tareas de la vista tienen que llevar "desde": "%s" (y no son las de la semana que se manda).' % (M.get('desde_hora') or lun))
        elif T.get('desde') is not None:
            errores.append('Las tareas son de la vista («desde»): para mandar la semana hacen falta las suyas («semana»).')
        elif T.get('semana') not in (None, a.semana):
            errores.append('Las tareas son de la semana %s, no de la %s.' % (T.get('semana'), a.semana))
    if errores:
        return fallo(errores)

    dias = [(lun + dt.timedelta(days=i)).isoformat() for i in range((dom - lun).days + 1)]
    ses = {x['id']: x for x in M['sesiones']}
    esperadas = [x['id'] for x in M['sesiones'] if any(d in dias for d in x['dias'])]
    partes = collections.Counter()
    buenas = []
    for n, t in enumerate(T['tareas'], 1):
        if not isinstance(t, dict):
            errores.append('Tarea %d: no es un objeto.' % n)
            continue
        nombre = t.get('nombre')
        if not isinstance(nombre, str) or not nombre.strip():
            errores.append('Tarea %d: falta el nombre.' % n)
            etq = 'Tarea %d' % n
        else:
            etq = 'Tarea %d «%s»' % (n, nombre[:60])
        clase = t.get('clase')
        mal = False
        if clase not in CLASES:
            errores.append('%s: la clase «%s» no vale (ya, nuevo o puesta).' % (etq, clase))
            mal = True
        if not isinstance(t.get('sesiones'), list):
            errores.append('%s: «sesiones» tiene que ser una lista.' % etq)
            continue
        ps = []
        for p in t['sesiones']:
            if not isinstance(p, dict) or not isinstance(p.get('id'), str):
                errores.append('%s: hay una sesión sin id.' % etq)
                mal = True
            elif p['id'] not in ses:
                errores.append('%s: la sesión %s no está en la medida.' % (etq, p['id']))
                mal = True
            elif not es_num(p.get('parte')) or p['parte'] <= 0:
                errores.append('%s: la sesión %s tiene parte %s (tiene que ser un número mayor que 0).' % (etq, p['id'], p.get('parte')))
                mal = True
            else:
                partes[p['id']] += p['parte']
                ps.append(p)
        am = t.get('a_mano')
        if clase in ('ya', 'nuevo'):
            if not isinstance(am, dict) or not es_num(am.get('prudente')):
                errores.append('%s: falta a_mano.prudente (un número de horas).' % etq)
                mal = True
            else:
                for k in ('probable', 'optimista'):
                    if k in am and not es_num(am[k]):
                        errores.append('%s: a_mano.%s no es un número.' % (etq, k))
                        mal = True
        if not mal:
            buenas.append((n, t, ps))
    for i in esperadas:
        if abs(partes[i] - 1) > 0.011:
            errores.append('La sesión %s «%s» suma %.2f partes (tiene que sumar 1).' % (i, ses[i].get('titulo') or '', partes[i]))
    if errores:
        return fallo(errores)

    res = []
    for n, t, ps in buenas:
        por_dia, min_sem, min_tot = collections.Counter(), 0.0, 0.0
        for p in ps:
            s = ses[p['id']]
            for d, m in s['dias'].items():
                if d in dias:
                    por_dia[d] += m * p['parte']
                    min_sem += m * p['parte']
            en_sem = sum(m for d, m in s['dias'].items() if d in dias)
            min_tot += s['presencia_min'] if p['parte'] >= 0.99 else en_sem * p['parte']
        if min_sem <= 0:
            continue
        # «estimacion»: «semana» = a_mano es solo lo de esta semana (no se toca); si no, es de la sesión entera y se reparte.
        fr = 1 if T.get('estimacion') == 'semana' else (min_sem / min_tot if min_tot else 1)
        am = t.get('a_mano') or {}
        mano = [0, 0, 0] if t['clase'] == 'puesta' else [round(float(am.get(k, 0)) * 60 * fr) for k in ('prudente', 'probable', 'optimista')]
        mano = [mano[0], max(mano[0], mano[1]), max(mano[0], mano[1], mano[2])]
        dd = {d: round(m, 2) for d, m in sorted(por_dia.items())}
        res.append(dict(nombre=t['nombre'], clase=t['clase'], min=min_sem, mano=mano, dias={d: m for d, m in dd.items() if m > 0},
                        actividad=t.get('actividad') or '', supuesto=t.get('supuesto') or '', confianza=t.get('confianza') or ''))
    suma = collections.Counter()
    for r in res:
        for d, m in r['dias'].items():
            suma[d] += m
    pres = {x['fecha']: x['presencia_min'] for x in M['dias']}
    for d in dias:
        if suma[d] > pres.get(d, 0) + 2:
            errores.append('El %s las tareas suman %.2f min y la presencia medida es %.2f min (más de 2 min de margen).' % (d, suma[d], pres.get(d, 0)))
    if errores:
        return fallo(errores)

    sal = {}
    if a.clave:
        sal['clave'] = a.clave
    sal['aprobado_por_cliente'] = bool(a.si)
    sal['periodo'] = dict(desde=lun.isoformat(), hasta=dom.isoformat())
    sal['medicion'] = dict(fuente='registros', hueco_min=M.get('hueco_min'),
                           dias=[{k: x[k] for k in CAMPOS_DIA} for x in M['dias'] if x['fecha'] in dias and x['presencia_min'] > 0])
    sal['tareas'] = [dict(id=i, descripcion=r['nombre'][:300], clase=r['clase'], actividad=r['actividad'], dias=r['dias'],
                          tiempo_sin_ia_min=dict(prudente=r['mano'][0], probable=r['mano'][1], optimista=r['mano'][2]),
                          supuestos=r['supuesto'], confianza=r['confianza']) for i, r in enumerate(res, 1)]
    if isinstance(T.get('sistemas'), list) and T['sistemas']:
        sal['sistemas'] = T['sistemas']
    if informe:
        sal['informe'] = informe
    sal['resumen'] = dict(notas='')
    if not a.vista:
        fd = os.open(a.salida, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
        with os.fdopen(fd, 'w', encoding='utf-8') as fh:
            json.dump(sal, fh, ensure_ascii=False, indent=1)

    orden = {c: i for i, c in enumerate(CLASES)}
    if a.vista:
        print('Desde el %s hasta el %s · %d tareas (solo para verlo: no se guarda ni se manda)' % (M.get('desde_hora') or lun, M.get('generado') or dom, len(res)))
    else:
        print('Semana del %s al %s · %d tareas' % (lun, dom, len(res)))
    print('%-6s  %-58s  %10s  %10s' % ('clase', 'tarea', 'con Claude', 'a mano'))
    for r in sorted(res, key=lambda r: (orden[r['clase']], -r['mano'][0])):
        nm = ' '.join(r['nombre'].split())
        nm = nm if len(nm) <= 58 else nm[:57] + '…'
        print('%-6s  %-58s  %10s  %10s' % (r['clase'], nm, hm(r['min']), hm(r['mano'][0])))
    print('Totales (a mano = prudente):')
    for k in CLASES:
        fs = [r for r in res if r['clase'] == k]
        print('  %-6s %3d tareas · con Claude %10s · a mano %10s' % (k, len(fs), hm(sum(round(r['min']) for r in fs)), hm(sum(r['mano'][0] for r in fs))))
    print('A mano: %s' % (('estimado solo lo de este tramo' if a.vista else 'estimado solo lo de esta semana') if T.get('estimacion') == 'semana' else 'estimado de la sesión entera y repartido por semanas según sus minutos'))
    n_sis = len(T['sistemas']) if isinstance(T.get('sistemas'), list) else 0
    if n_sis:
        print('Sistemas: %d (%s)' % (n_sis, 'sus usos no están en estas sumas' if a.vista else 'el ahorro de sus usos lo cuenta el servidor'))
    if a.vista:
        print('No se ha escrito ningún envío.')
        return 0
    print('Aprobado por el cliente: %s' % ('sí' if a.si else 'no'))
    print('Guardado en', os.path.abspath(a.salida))
    return 0


if __name__ == '__main__':
    if sys.argv[1:2] == ['entrega']:
        sys.exit(entrega(sys.argv[2:]))
    sys.exit(main())
