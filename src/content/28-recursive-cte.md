id: recursive-cte
order: 28
title: Recursive CTEs: Trees, Graphs & Series
level: expert
icon: 🌲
prereqs: cte
keywords: recursive cte with recursive hierarchy org chart tree graph path cycle bill of materials depth anchor union all
summary: Walk hierarchies and graphs of any depth (org charts, category trees, bills of materials) with WITH RECURSIVE, and stop runaway loops.

## explain
A normal CTE runs once. A **recursive CTE** refers to *itself*, so SQL can follow a parent→child link an unknown number of levels deep: an employee's manager's manager, a category inside a category, a part made of parts.

```sql
WITH RECURSIVE name AS (
    SELECT ...            -- 1. anchor: the starting rows
  UNION ALL
    SELECT ...            -- 2. recursive step: reads the rows found in the previous round
    FROM name JOIN ...
)
SELECT * FROM name;
```

### How it runs
1. Run the **anchor** query. Its rows are the first "working set" and also go into the result.
2. Run the **recursive step** with `name` meaning *only the rows produced by the previous round*. New rows go into the result and become the next working set.
3. Stop when a round produces **no rows**. The result is everything collected.

### Two directions
- **Down** a tree: anchor = the root, step joins children whose `manager_id` equals a row already found.
- **Up** a tree: anchor = one employee, step joins the *manager* of each row found.

### Useful extra columns
- `depth`: start at 0 or 1 and add 1 in each round.
- `path`: build a text or array path (`path || ' > ' || name`) to show the full route.

### Cycles and safety
If the data has a loop (A manages B, B manages A) a `UNION ALL` recursion never stops. Defences:
- Keep an array of visited ids and refuse to revisit: `WHERE NOT (child.id = ANY(path))`.
- Use `UNION` (not `UNION ALL`) so identical rows are discarded (only works if the rows carry no ever-changing column such as depth).
- Add a depth limit (`WHERE depth < 20`) as a belt-and-braces guard.
PostgreSQL also has `CYCLE id SET is_cycle USING path` to do this for you.

### When not to use it
Recursion is for **variable-depth** links. For a fixed number of levels, plain self-joins are simpler. For simply generating numbers or dates, `generate_series` is shorter and faster.

## analogy
Finding all your relatives: start with yourself (anchor), then repeatedly add the parents of everyone you just found (recursive step), and stop when nobody new appears. Keeping a list of names you have already met stops you looping if two cousins turn out to be listed as each other's parent.

## syntax
```sql
WITH RECURSIVE tree AS (
  SELECT employee_id, name, manager_id, 0 AS depth
  FROM employees WHERE manager_id IS NULL
  UNION ALL
  SELECT e.employee_id, e.name, e.manager_id, t.depth + 1
  FROM employees e
  JOIN tree t ON e.manager_id = t.employee_id
)
SELECT * FROM tree;
```

## realWorld
Org charts ("everyone under this VP"), product category trees, folder structures, bills of materials ("all parts needed for one bike"), network and lineage graphs ("every table downstream of this one") and permission inheritance are all recursive queries. Data lineage tools run exactly this kind of query over their metadata tables. Interviews love "find all direct and indirect reports".

## takeaways
- A recursive CTE has an anchor, a `UNION ALL`, and a recursive step that reads the previous round.
- It stops when a round returns no rows.
- Carry `depth` and `path` columns to see levels and routes.
- Guard against cycles with a visited-path check, `CYCLE`, or a depth limit.
- Use it for variable-depth hierarchies; use `generate_series` for plain sequences.

## example: Counting with recursion
```sql
WITH RECURSIVE n AS (
  SELECT 1 AS i
  UNION ALL
  SELECT i + 1 FROM n WHERE i < 5
)
SELECT i FROM n;
```
The anchor gives 1; each round adds one more number until the `WHERE i < 5` produces nothing.

## example: The whole org chart with depth and path
```sql
WITH RECURSIVE org AS (
  SELECT employee_id, name, manager_id, 0 AS depth, name::text AS path
  FROM employees WHERE manager_id IS NULL
  UNION ALL
  SELECT e.employee_id, e.name, e.manager_id, o.depth + 1, o.path || ' > ' || e.name
  FROM employees e JOIN org o ON e.manager_id = o.employee_id
)
SELECT repeat('  ', depth) || name AS indented, depth, path
FROM org
ORDER BY path;
```
Sorting by the path text keeps every employee right under their manager.

## example: Walking up: the chain of command
```sql
WITH RECURSIVE chain AS (
  SELECT employee_id, name, manager_id, 0 AS steps_up
  FROM employees WHERE name = 'Liam Walsh'
  UNION ALL
  SELECT m.employee_id, m.name, m.manager_id, c.steps_up + 1
  FROM employees m JOIN chain c ON m.employee_id = c.manager_id
)
SELECT steps_up, name FROM chain ORDER BY steps_up;
```
The step joins each row's *manager*, so the recursion climbs until the CEO (whose manager_id is NULL) finds no manager.

## example: A graph with a cycle, stopped by a visited path
```sql
CREATE TEMP TABLE links (src text, dst text);
INSERT INTO links VALUES ('A','B'), ('B','C'), ('C','A'), ('C','D');

WITH RECURSIVE walk AS (
  SELECT src, dst, ARRAY[src, dst] AS visited
  FROM links WHERE src = 'A'
  UNION ALL
  SELECT l.src, l.dst, w.visited || l.dst
  FROM links l JOIN walk w ON l.src = w.dst
  WHERE NOT l.dst = ANY (w.visited)
)
SELECT array_to_string(visited, '->') AS route FROM walk ORDER BY 1;
```
Without the `NOT ... = ANY(visited)` test, the A→B→C→A loop would run forever. Routes that would return to a visited node are simply not extended.

## example: Bill of materials: total quantity of each raw part
```sql
CREATE TEMP TABLE bom (parent text, child text, qty int);
INSERT INTO bom VALUES
  ('bike','frame',1), ('bike','wheel',2),
  ('wheel','rim',1), ('wheel','spoke',36), ('frame','tube',3);

WITH RECURSIVE need AS (
  SELECT child, qty FROM bom WHERE parent = 'bike'
  UNION ALL
  SELECT b.child, n.qty * b.qty
  FROM bom b JOIN need n ON b.parent = n.child
)
SELECT child AS part, SUM(qty) AS total_needed
FROM need
WHERE child NOT IN (SELECT parent FROM bom)
GROUP BY child
ORDER BY child;
```
Quantities multiply down the tree (2 wheels × 36 spokes = 72 spokes). Filtering to parts that are never a parent leaves only the raw parts.

## challenge: easy ordered
Use a recursive CTE to return `n` and `square` (n × n) for every n from 1 to 10.

### hint
Anchor `SELECT 1`, step `SELECT n + 1 ... WHERE n < 10`, then `SELECT n, n * n AS square`.

### solution
```sql
WITH RECURSIVE s AS (
  SELECT 1 AS n
  UNION ALL
  SELECT n + 1 FROM s WHERE n < 10
)
SELECT n, n * n AS square FROM s ORDER BY n;
```

### explain
The `WHERE n < 10` is the stop condition: when n = 10 the next round would produce 11, which is filtered out, so the recursion ends.

## challenge: medium ordered
List every direct **and indirect** report of **Michael Ross** (not Michael himself) with their `depth` below him (1 = direct report). Return `name` and `depth`, ordered by depth, then name.

### hint
Anchor on employees whose manager is Michael (depth 1), then join employees whose manager_id is in the previous round, adding 1 to depth.

### solution
```sql
WITH RECURSIVE team AS (
  SELECT e.employee_id, e.name, 1 AS depth
  FROM employees e
  WHERE e.manager_id = (SELECT employee_id FROM employees WHERE name = 'Michael Ross')
  UNION ALL
  SELECT e.employee_id, e.name, t.depth + 1
  FROM employees e JOIN team t ON e.manager_id = t.employee_id
)
SELECT name, depth FROM team ORDER BY depth, name;
```

### explain
Tom Becker and Aisha Bello report directly to Michael (depth 1); Liam Walsh and Zara Ahmed report to Tom (depth 2).

## challenge: hard ordered
For every manager, count the people in their **whole team** (all levels below, not only direct reports). Return `name` and `team_size` for managers only (people with at least one report), ordered by `team_size` descending, then name.

### hint
Carry the original manager along as a `root` column: anchor = (manager, direct report) pairs, step = replace the report with *their* reports but keep `root`. Then `COUNT(*) GROUP BY root`.

### solution
```sql
WITH RECURSIVE reach AS (
  SELECT manager_id AS root, employee_id
  FROM employees WHERE manager_id IS NOT NULL
  UNION ALL
  SELECT r.root, e.employee_id
  FROM reach r JOIN employees e ON e.manager_id = r.employee_id
)
SELECT m.name, COUNT(*) AS team_size
FROM reach r JOIN employees m ON m.employee_id = r.root
GROUP BY m.name
ORDER BY team_size DESC, m.name;
```

### explain
Because `root` is carried unchanged through every round, each (manager, descendant) pair appears once, and counting them per root gives the whole team size. Sarah Chen's team is 10 (everyone else).

## quiz
### What makes a recursive CTE stop?
- [ ] The LIMIT clause is always required
- [x] A round of the recursive step returns no new rows
- [ ] PostgreSQL stops after 100 rounds
- [ ] When the anchor query is empty only
> The engine keeps feeding the previous round into the step until a round is empty. A bad join or a cycle can make that never happen.

### In the recursive step, what does the CTE name refer to?
- [ ] The final complete result
- [x] Only the rows produced by the previous round
- [ ] The base table
- [ ] The anchor rows forever
> This is why each round only adds the next level of the hierarchy.

### How do you protect a graph walk against cycles?
- [ ] Use SELECT DISTINCT in the final query
- [x] Keep a visited path (array) and refuse to revisit, or use CYCLE or a depth limit
- [ ] Use ORDER BY inside the CTE
- [ ] Cycles cannot happen in SQL
> DISTINCT in the outer query runs only after recursion ends, so it cannot prevent an infinite loop.

### To get a plain list of the numbers 1 to 1000, which is simplest?
- [ ] A recursive CTE
- [x] generate_series(1, 1000)
- [ ] A cursor
- [ ] A self-join
> Recursion is for variable-depth links; generate_series is built for sequences.

## mistake: Forgetting the stop condition
A recursive step with no WHERE (or one that is always true) never returns an empty round. In a lab it just hangs; in production it eats memory. Always add a natural end (`depth < N`, a visited check or a finite tree).

## mistake: Using UNION when you need counts
`UNION` removes duplicate rows, which can silently drop legitimate repeats (like the same part reached by two routes in a bill of materials). Use `UNION ALL` and de-duplicate deliberately.

## mistake: Joining in the wrong direction
`e.manager_id = t.employee_id` walks **down** (finds children). `m.employee_id = c.manager_id` walks **up**. Swapping them returns an empty or wrong result, so test on a tiny tree.

## study
- Rebuild the org-chart example and add a `team_size` column using a second CTE.
- Create your own `categories(id, parent_id, name)` table and print a breadcrumb path for each row.
- Add a deliberate cycle to a small edge table and watch the visited-path guard cope.
- Do the Practice tasks, then try writing the "upward" and "downward" versions from memory.

## resources
- [WITH Queries (PostgreSQL docs)](https://www.postgresql.org/docs/current/queries-with.html) — official, includes RECURSIVE, SEARCH and CYCLE
- [Recursive queries (Modern SQL)](https://modern-sql.com/feature/with-recursive) — portable behaviour across databases
- [PostgreSQL Tutorial: Recursive Query](https://www.postgresqltutorial.com/postgresql-tutorial/postgresql-recursive-query/) — step-by-step examples
