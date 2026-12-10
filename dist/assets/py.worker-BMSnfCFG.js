const e={customers:`customer_id,first_name,last_name,email,city,country,signup_date
1,Alice,Johnson,alice@example.com,New York,USA,2023-01-15
2,Bob,Smith,bob@example.com,London,UK,2023-02-03
3,Carla,Gomez,carla@example.com,Madrid,Spain,2023-02-20
4,David,Lee,david@example.com,Toronto,Canada,2023-03-11
5,Emma,Brown,emma@example.com,London,UK,2023-04-02
6,Farid,Khan,,Dubai,UAE,2023-05-19
7,Grace,Kim,grace@example.com,Seoul,South Korea,2023-06-07
8,Hiro,Tanaka,hiro@example.com,Tokyo,Japan,2023-07-23
9,Isla,Murphy,isla@example.com,Dublin,Ireland,2023-08-14
10,Jack,Wilson,jack@example.com,,USA,2023-09-30
11,Karim,Haddad,karim@example.com,Paris,France,2023-11-05
12,Lena,Fischer,lena@example.com,Berlin,Germany,2024-01-12
13,Mateo,Rossi,mateo@example.com,Rome,Italy,2024-02-28
14,Nora,Ali,nora@example.com,Chicago,USA,2024-03-17
15,Omar,Saleh,omar@example.com,,UAE,2024-04-09
`,products:`product_id,name,category,price,stock
1,Wireless Mouse,Electronics,24.99,150
2,Mechanical Keyboard,Electronics,89.50,60
3,USB-C Hub,Electronics,39.00,0
4,27-inch Monitor,Electronics,279.99,25
5,Desk Lamp,Home,32.00,80
6,Office Chair,Furniture,199.00,15
7,Standing Desk,Furniture,449.00,8
8,Notebook Pack,Stationery,12.50,300
9,Gel Pens (10),Stationery,8.99,500
10,Coffee Mug,Home,14.00,120
11,Noise-Cancelling Headphones,Electronics,199.00,30
12,Plant Pot,Home,18.75,0
`,orders:`order_id,customer_id,order_date,status
1,1,2024-01-05,delivered
2,2,2024-01-12,delivered
3,1,2024-02-02,delivered
4,3,2024-02-14,delivered
5,4,2024-02-20,cancelled
6,5,2024-03-01,delivered
7,6,2024-03-15,shipped
8,7,2024-03-22,delivered
9,2,2024-04-03,delivered
10,8,2024-04-18,shipped
11,9,2024-05-06,delivered
12,10,2024-05-21,pending
13,11,2024-06-02,delivered
14,12,2024-06-15,shipped
15,1,2024-07-04,pending
16,14,2024-07-19,delivered
17,5,2024-08-08,cancelled
18,3,2024-08-30,delivered
19,7,2024-09-12,pending
20,2,2024-10-01,shipped
`,order_items:`order_id,product_id,quantity,unit_price
1,1,2,24.99
1,8,3,12.50
2,2,1,89.50
3,3,1,39.00
3,4,1,279.99
4,5,2,32.00
4,6,1,199.00
5,7,1,449.00
6,10,4,14.00
6,11,1,189.00
7,1,1,24.99
7,9,5,8.99
8,1,1,24.99
8,2,1,89.50
8,3,2,39.00
9,8,10,12.50
10,4,2,279.99
11,5,1,32.00
11,10,2,14.00
12,6,2,199.00
13,9,2,8.99
13,11,1,199.00
14,6,1,199.00
14,7,1,449.00
15,10,1,14.00
16,1,1,24.99
16,2,1,85.00
17,8,4,12.50
18,4,1,279.99
19,5,1,32.00
19,9,3,8.99
20,3,1,39.00
20,11,1,199.00
`,employees:`employee_id,name,department,manager_id,salary,hire_date
1,Sarah Chen,Executive,,250000.00,2015-03-01
2,Michael Ross,Engineering,1,180000.00,2016-06-15
3,Priya Patel,Sales,1,150000.00,2017-01-10
4,Tom Becker,Engineering,2,120000.00,2018-09-03
5,Aisha Bello,Engineering,2,125000.00,2019-04-22
6,Liam Walsh,Engineering,4,95000.00,2021-02-01
7,Sofia Rossi,Sales,3,90000.00,2020-07-13
8,Noah Davis,Sales,3,85000.00,2022-01-17
9,Mia Wong,Support,1,70000.00,2021-11-08
10,Lucas Martin,Support,9,60000.00,2023-05-30
11,Zara Ahmed,Engineering,4,98000.00,2023-08-21
`},t=`https://cdn.jsdelivr.net/pyodide/v314.0.8/full/`;let n=null,r=null;function i(){return r||=(async()=>{a({status:`Downloading Python…`});let{loadPyodide:r}=await import(
/* @vite-ignore */
`${t}pyodide.mjs`);n=await r({indexURL:t}),n.FS.mkdirTree(`/data`);for(let[t,r]of Object.entries(e))n.FS.writeFile(`/data/${t}.csv`,r);n.runPython(`
import ast, contextlib, inspect, io, linecache, traceback, sys

_lab_ns = {'__name__': '__main__'}

def _format_error(e, code):
    frames = [f for f in traceback.extract_tb(e.__traceback__) if f.filename == '<cell>']
    lines = []
    if frames:
        lines.append('Traceback (most recent call last):')
        for f in frames:
            where = f'  line {f.lineno}' + ('' if f.name == '<module>' else f', in {f.name}')
            lines.append(where)
            if f.line:
                lines.append('    ' + f.line.strip())
    lines.append(''.join(traceback.format_exception_only(type(e), e)).strip())
    return '\\n'.join(lines)

async def _run_cell(code, ns):
    """Run code like a notebook cell: capture output, show the value of a last bare expression,
    and allow top-level await (for asyncio examples)."""
    linecache.cache['<cell>'] = (len(code), None, code.splitlines(True), '<cell>')
    buf = io.StringIO()
    result_text = result_html = error = None
    flags = ast.PyCF_ALLOW_TOP_LEVEL_AWAIT
    with contextlib.redirect_stdout(buf), contextlib.redirect_stderr(buf):
        try:
            tree = ast.parse(code, '<cell>', 'exec')
            last = None
            if tree.body and isinstance(tree.body[-1], ast.Expr):
                last = ast.Expression(tree.body.pop().value)
            r = eval(compile(tree, '<cell>', 'exec', flags=flags), ns)
            if inspect.iscoroutine(r):
                await r
            if last is not None:
                val = eval(compile(last, '<cell>', 'eval', flags=flags), ns)
                if inspect.iscoroutine(val):
                    val = await val
                if val is not None:
                    result_text = repr(val)
                    if hasattr(val, '_repr_html_'):
                        try:
                            result_html = val._repr_html_()
                        except Exception:
                            pass
        except BaseException as e:
            error = _format_error(e, code)
    return {'stdout': buf.getvalue(), 'text': result_text, 'html': result_html, 'error': error}

async def _run_isolated(code, check):
    ns = {'__name__': '__main__'}
    first = await _run_cell(code, ns)
    if first['error'] or not check:
        first['check'] = None
        return first
    second = await _run_cell(check, ns)
    first['check'] = second['stdout'] + (second['text'] + '\\n' if second['text'] else '')
    if second['error']:
        first['error'] = 'Your code ran, but the checker failed:\\n' + second['error']
    return first

def _lab_reset():
    _lab_ns.clear()
    _lab_ns['__name__'] = '__main__'
`),a({status:`ready`})})(),r}function a(e){self.postMessage(e)}async function o(e){/\bzoneinfo\b/.test(e)&&await n.loadPackage(`tzdata`,{messageCallback:()=>{},errorCallback:()=>{}}),/\b(pandas|pyarrow|parquet)\b/.test(e)&&!n.loadedPackages.pyarrow&&!self.__pandasImported&&(a({status:`Loading pandas + pyarrow…`}),await n.loadPackage([`pandas`,`pyarrow`],{messageCallback:()=>{},errorCallback:()=>{}})),/\bpandas\b/.test(e)&&(self.__pandasImported=!0),await n.loadPackagesFromImports(e,{messageCallback:e=>{/^Loading /.test(e)&&a({status:e.replace(/,? ?(from|in) .*$/,`…`)})},errorCallback:()=>{}})}function s(e){let t=e.toJs({dict_converter:Object.fromEntries});return e.destroy(),t}const c={init:async()=>(await i(),!0),async lab(e){await i(),await o(e);let t=s(await n.globals.get(`_run_cell`)(e,n.globals.get(`_lab_ns`)));return a({status:`ready`}),t},async isolated(e,t){await i(),await o(e+`
`+(t||``));let r=s(await n.globals.get(`_run_isolated`)(e,t||null));return a({status:`ready`}),r},async reset(){return await i(),n.runPython(`_lab_reset()`),!0}};self.onmessage=async({data:{id:e,op:t,args:n}})=>{try{self.postMessage({id:e,result:await c[t](...n)})}catch(t){self.postMessage({id:e,error:{message:String(t.message||t)}})}};