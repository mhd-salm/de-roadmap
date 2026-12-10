# Runs Python lesson snippets the same way the in-browser Python Lab does (see src/py.worker.js).
# Input: JSON file with {"data_dir": ..., "jobs": [{"key", "code", "check", "expect_error"}]}
import ast, asyncio, contextlib, inspect, io, json, linecache, sys, traceback

def run_cell(code, ns):
    return asyncio.run(_run_cell(code, ns))

async def _run_cell(code, ns):
    linecache.cache['<cell>'] = (len(code), None, code.splitlines(True), '<cell>')
    buf = io.StringIO()
    text = error = None
    with contextlib.redirect_stdout(buf), contextlib.redirect_stderr(buf):
        try:
            tree = ast.parse(code, '<cell>', 'exec')
            last = None
            if tree.body and isinstance(tree.body[-1], ast.Expr):
                last = ast.Expression(tree.body.pop().value)
            flags = ast.PyCF_ALLOW_TOP_LEVEL_AWAIT
            r = eval(compile(tree, '<cell>', 'exec', flags=flags), ns)
            if inspect.iscoroutine(r):
                await r
            if last is not None:
                val = eval(compile(last, '<cell>', 'eval', flags=flags), ns)
                if inspect.iscoroutine(val):
                    val = await val
                if val is not None:
                    text = repr(val)
        except BaseException as e:
            error = ''.join(traceback.format_exception_only(type(e), e)).strip()
    return buf.getvalue(), text, error

def main():
    spec = json.load(open(sys.argv[1], encoding='utf-8'))
    data_dir = spec['data_dir']
    tmp_dir = data_dir.rsplit('/', 1)[0] + '/tmp'
    import os; os.makedirs(tmp_dir, exist_ok=True)
    results = []
    for job in spec['jobs']:
        fix = lambda s: s.replace('/data/', data_dir + '/').replace('/tmp/', tmp_dir + '/').replace('"/data"', '"' + data_dir + '"') if s else s
        outs = []
        for _ in range(2 if job.get('check') else 1):
            ns = {'__name__': '__main__'}
            out, text, err = run_cell(fix(job['code']), ns)
            chk = None
            if not err and job.get('check'):
                o2, t2, e2 = run_cell(fix(job['check']), ns)
                chk = o2 + (t2 + '\n' if t2 else '')
                if e2: err = 'checker failed: ' + e2
            outs.append((out, text, err, chk))
        out, text, err, chk = outs[0]
        results.append({'key': job['key'], 'stdout': out, 'text': text, 'error': err, 'check': chk,
                        'deterministic': len(outs) == 1 or outs[0][3] == outs[1][3], 'expect_error': job.get('expect_error', False)})
    json.dump(results, sys.stdout)

main()
