id: web-scraping
title: Web scraping and polite crawling
level: intermediate
summary: Check robots.txt, parse HTML with a real parser, rate-limit and cache requests and detect layout changes, all runnable offline on sample pages.
keywords: web scraping crawler robots.txt html parser rate limit politeness user agent cache selectors beautifulsoup layout change

## explain
Prefer an **official API** or a downloadable dataset. When only HTML exists, scrape **responsibly**:

1. **Check the rules**: the site's terms of service and `robots.txt`. Some pages are off limits, and some data is licensed or personal. When unsure, do not scrape.
2. **Identify yourself**: a clear User-Agent with contact information.
3. **Be gentle**: limit request rate (one every second or slower), honour `Crawl-delay`, cache pages so you never fetch the same URL twice, retry politely on errors.
4. **Parse with a real HTML parser** (Beautiful Soup, lxml, or the standard library `html.parser`), never regex, because markup is irregular.
5. **Store raw HTML** with URL and timestamp, then parse from storage, so a parsing bug does not force a re-crawl.
6. **Expect change**: sites redesign without notice. Test selectors, alert when an expected field is missing, and keep sample pages as test fixtures.

The Python Lab has no network access to arbitrary sites, so the examples parse sample HTML held in strings. The code is the same you would run on downloaded pages.

## analogy
Scraping politely is like visiting a shop to copy prices: you read the sign on the door (robots.txt), do not block the entrance (rate limit), and keep your notes so you do not walk in twice.

## realWorld
Price tracking, job listing aggregation and research datasets rely on scraping. Pipelines that survive are the ones with raw storage, selector tests and alerts for layout changes.

## takeaways
- Prefer APIs; read robots.txt and the terms first.
- Identify yourself and rate-limit.
- Parse with an HTML parser and store the raw pages.
- Test selectors and alert on missing fields.

## example: Respecting robots.txt
```python
from urllib.robotparser import RobotFileParser
robots = """User-agent: *
Disallow: /private/
Crawl-delay: 2

User-agent: BadBot
Disallow: /
"""
rp = RobotFileParser()
rp.parse(robots.splitlines())
ua = "my-data-pipeline (contact: me@example.com)"
print(rp.can_fetch(ua, "https://site.test/products"),
      rp.can_fetch(ua, "https://site.test/private/x"),
      rp.can_fetch("BadBot", "https://site.test/products"),
      rp.crawl_delay(ua))
```
The public path is allowed, the private one is not, a named bad bot is banned entirely, and the site asks for 2 seconds between requests.

## example: Parse HTML with the standard library
```python
from html.parser import HTMLParser
html = """
<ul class="products">
  <li class="item"><span class="name">Pen</span> <span class="price">$1.50</span></li>
  <li class="item"><span class="name">Notebook</span> <span class="price">$4.25</span></li>
  <li class="item"><span class="name">Ink</span></li>
</ul>"""
class Items(HTMLParser):
    def __init__(self):
        super().__init__()
        self.items, self.cur, self.field = [], None, None
    def handle_starttag(self, tag, attrs):
        cls = dict(attrs).get("class")
        if tag == "li" and cls == "item":
            self.cur = {}
        elif tag == "span" and cls in ("name", "price"):
            self.field = cls
    def handle_data(self, data):
        if self.cur is not None and self.field:
            self.cur[self.field] = data.strip()
            self.field = None
    def handle_endtag(self, tag):
        if tag == "li" and self.cur is not None:
            self.items.append(self.cur); self.cur = None
p = Items(); p.feed(html)
rows = [{"name": i["name"], "price": float(i["price"].lstrip("$")) if "price" in i else None} for i in p.items]
print(rows)
```
The third product has no price, which is exactly the kind of gap you detect and report rather than crash on.

## example: A polite fetcher with cache and rate limit
```python
class PoliteFetcher:
    def __init__(self, fetch, min_interval=1.0):
        self.fetch, self.min_interval = fetch, min_interval
        self.cache, self.last, self.clock, self.waits = {}, None, 0.0, []
    def get(self, url):
        if url in self.cache:
            return self.cache[url]
        if self.last is not None and self.clock - self.last < self.min_interval:
            wait = self.min_interval - (self.clock - self.last)
            self.waits.append(round(wait, 2)); self.clock += wait      # real code: time.sleep(wait)
        self.last = self.clock
        self.cache[url] = self.fetch(url)
        return self.cache[url]
calls = []
pf = PoliteFetcher(lambda u: calls.append(u) or f"<html>{u}</html>", 1.0)
for u in ["/a", "/b", "/a", "/c"]:
    pf.get(u)
print(calls, pf.waits)
```
The repeated `/a` is served from cache and never fetched, and the other requests are spaced one second apart.

## challenge: easy
Write `allowed(robots_text, url)` returning whether `my-bot` may fetch `url` under the given robots.txt. Set `r = [allowed(R, u) for u in ("https://x.test/a", "https://x.test/admin/panel")]`.

### starter
```python
R = "User-agent: *\nDisallow: /admin/\n"
```

### hint
`RobotFileParser().parse(text.splitlines())` and `can_fetch`.

### solution
```python
from urllib.robotparser import RobotFileParser
R = "User-agent: *\nDisallow: /admin/\n"
def allowed(robots_text, url):
    rp = RobotFileParser()
    rp.parse(robots_text.splitlines())
    return rp.can_fetch("my-bot", url)
r = [allowed(R, u) for u in ("https://x.test/a", "https://x.test/admin/panel")]
```

### check
```python
print(r)
```

### explain
Make this check part of the fetcher so a forbidden URL never even leaves your machine.

## challenge: medium
Write `extract_links(html)` using `HTMLParser` that returns the sorted list of unique `href` values from `<a>` tags that start with `/product/`. Set `r = extract_links(page)`.

### starter
```python
page = '<a href="/product/2">B</a><a href="/about">About</a><a href="/product/1">A</a><a href="/product/2">B again</a><a>no href</a>'
```

### hint
In `handle_starttag`, for tag `a`, read `dict(attrs).get("href")` and collect into a set.

### solution
```python
from html.parser import HTMLParser
page = '<a href="/product/2">B</a><a href="/about">About</a><a href="/product/1">A</a><a href="/product/2">B again</a><a>no href</a>'
class Links(HTMLParser):
    def __init__(self):
        super().__init__()
        self.links = set()
    def handle_starttag(self, tag, attrs):
        if tag == "a":
            href = dict(attrs).get("href")
            if href and href.startswith("/product/"):
                self.links.add(href)
def extract_links(html):
    p = Links(); p.feed(html)
    return sorted(p.links)
r = extract_links(page)
```

### check
```python
print(r)
```

### explain
Collecting links this way is how a crawler discovers the next pages to fetch, with de-duplication so it never loops.

## quiz
### What should you check before scraping a site?
- [ ] Nothing, public pages are free to take
- [x] robots.txt and the terms of service, and whether an official API exists
- [ ] Only the page size
- [ ] Only the language
> Legal and ethical rules matter as much as technical ones.

### Why store the raw HTML?
- [ ] To use more storage
- [x] You can re-parse after fixing a bug without crawling again
- [ ] Websites require it
- [ ] It makes parsing faster
> Raw pages decouple fetching from parsing.

## mistake: Parsing HTML with regular expressions
Markup varies and breaks regexes. Use an HTML parser with selectors.

## mistake: No alert when a selector stops matching
A redesign silently fills your table with nulls. Count missing fields and fail the run.

## study
- Write a parser for one sample page and a test that fails if a required field is missing.
- Add robots.txt checking, a User-Agent with contact details and a one-second delay to a fetcher.

## resources
- [Beautiful Soup documentation](https://www.crummy.com/software/BeautifulSoup/bs4/doc/) — HTML parsing
- [robots.txt specification (RFC 9309)](https://www.rfc-editor.org/rfc/rfc9309) — the standard
