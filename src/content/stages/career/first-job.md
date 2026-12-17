id: first-job
title: Getting your first data engineering job: routes, requirements and proof
level: beginner
summary: A realistic plan for the first role: the common entry routes, what junior postings ask for, an AWS-first stack, portfolio proof, and the SQL screen you will face.
keywords: first job entry level junior data engineer analyst analytics engineer route aws portfolio resume interview sql screen job postings skills honest market

## explain
> **Honest starting point.** Entry-level data engineering roles are competitive and relatively scarce. Many data engineers got their first DE role *after* working as an analyst, BI developer, software engineer or database/support engineer. Hiring conditions vary by country, industry and year, and nobody can promise a timeline or a number of applications. This lesson gives you a plan that **improves your odds**, not a guarantee, and it avoids made-up statistics. Check the claims against postings in *your* market (an exercise below).

### Routes in (most common first)
| Route | Why it works | Typical gap to close |
|---|---|---|
| **Data analyst / BI developer → analytics engineer → data engineer** | You already know the business questions and SQL; analytics engineering (dbt, modelling, tests) is the bridge | Python, orchestration, cloud, software practices (Git, tests, CI) |
| **Software engineer → data engineer** | Strong engineering habits transfer directly; often the easiest switch | SQL depth, data modelling, warehouse and pipeline concepts |
| **DBA / sysadmin / support / QA → data engineer** | You know databases, Linux and operations | Python, cloud, modern ELT tooling |
| **Internal move** (finance, ops, product analytics → data team) | Domain knowledge plus a manager who has seen your work | A visible project that automates something real |
| **Graduate or intern programmes, apprenticeships** | Designed for beginners | Competitive: a strong portfolio and fundamentals still decide |
| **Direct junior data engineer** | It exists, mostly in larger companies | Everything below, plus patience |
A first job as an **analyst or analytics engineer is a legitimate success**, not a detour: you get paid to use the same SQL and warehouse skills, and many people step across to data engineering within a year or two.

### What junior postings tend to ask for
Read ten to twenty postings for roles you want and tally the requirements; the pattern is consistent:
1. **SQL** (joins, aggregation, window functions, CTEs, query tuning basics). Nearly always required and always tested.
2. **Python** (functions, files, APIs, pandas; basic tests and packaging).
3. **One cloud, with hands-on use.** Pick one and go deep rather than skimming three.
4. **Fundamentals**: data modelling (star schema), ETL vs ELT, batch vs streaming, partitioning, idempotency, data quality.
5. **Tooling you can name and demonstrate**: Git, Linux/shell, an orchestrator (Airflow), dbt, a warehouse (Redshift, Snowflake or BigQuery), Docker.
Nice to have for juniors: Spark, Kafka, Terraform. Do not spend months on them before the list above is solid.

### Why an AWS-first focus
AWS is the largest cloud provider in most industry surveys, so more postings mention it, and its data services map directly to the roadmap stages: **S3** (lake storage), **IAM** (access), **Glue** (ETL and catalog), **Athena** (SQL on S3), **Redshift** (warehouse), **Lambda** (small event-driven jobs), **Kinesis/MSK** (streams), **MWAA** (managed Airflow), **EMR** or **Glue** for Spark. Learning one cloud deeply makes the others quicker to learn (Azure and GCP have equivalents for each). If your target employers use Azure or GCP, follow them instead: look at local postings. The AWS Certified Data Engineer – Associate is a useful structure for studying (see the certifications lesson), but a certificate without projects convinces few hiring managers.

### Proof of skill: projects that employers value
The Portfolio lesson explains how to build them; the key points for a first job:
- **One end-to-end batch project in the cloud**: public API or files → S3 → transform → warehouse → dbt models with tests → a dashboard, orchestrated, deployed with infrastructure as code, with a README and architecture diagram.
- **Evidence of engineering habits**: tests, CI, data-quality checks, idempotent reruns, logging, a cost note ("this costs about X per month and here is how I kept it low").
- **Writing**: a short post or README section explaining one trade-off you decided and why. Hiring managers read these.
- **Real data and real messiness**: skip the tutorial dataset everyone uses; choose one with late data, duplicates and schema changes, and show how you handled them.
- Keep projects **small, finished and running** over large and abandoned.

### Making the application work
- Tailor the resume to the posting's words; lead with projects and outcomes, not course lists.
- Put the repository links at the top, with README screenshots.
- Apply broadly: data engineer, analytics engineer, BI engineer, data analyst (technical), platform and ETL developer.
- Network: a referral from someone who has seen your work beats a cold application. Share projects publicly and ask for feedback.
- Practise the interview loops (next section and the Interview lesson).

### The SQL screen you will face
Almost every loop starts with SQL under time pressure. The standard problems are: find rows with no match (anti-join), de-duplicate keeping the latest, n-th highest per group, running totals, month-over-month change, and a gaps/sessions problem. The examples and challenges below are exactly this style, on the shop data.

## analogy
Getting hired is like **crossing a river on stepping stones**. A direct jump to "data engineer" is far; analyst, analytics engineer and internal moves are closer stones. Your projects are the proof that each stone will hold your weight.

## realWorld
A support analyst who learned SQL built a pipeline that loaded a public transport API into S3 and Redshift with Airflow and dbt tests, wrote up the cost and the failure modes, and used it to move into an analytics engineering role. Within a couple of years the day job had become data engineering. This is a pattern, not a promise: what stays constant is that evidence of working, finished, tested pipelines beats a list of course certificates.

## takeaways
- Entry-level data engineering is competitive; analyst, analytics-engineer and software roles are common stepping stones, and valid destinations in themselves.
- Junior postings consistently want SQL, Python, one cloud, fundamentals and tooling you can show.
- Go deep on one cloud (AWS is a sensible default, but follow the postings in your market).
- One or two finished, tested, documented, cloud-deployed projects beat many tutorials and certificates.
- SQL is tested in nearly every interview: practise the standard patterns until they are automatic.

## example: Find customers who never ordered (anti-join)
```sql
SELECT c.customer_id, c.first_name
FROM customers c
WHERE NOT EXISTS (SELECT 1 FROM orders o WHERE o.customer_id = c.customer_id)
ORDER BY c.customer_id;
```
`NOT EXISTS` is the safest anti-join: it handles NULLs correctly, unlike `NOT IN` with a nullable column.

## example: Keep only the latest row per key (de-duplication)
```sql
CREATE TEMP TABLE raw_events (event_id int, user_id int, plan text, updated_at timestamp);
INSERT INTO raw_events VALUES
  (1, 10, 'free',  '2024-01-01 10:00'), (2, 10, 'pro',  '2024-02-01 09:00'),
  (3, 11, 'free',  '2024-01-15 12:00'), (4, 10, 'team', '2024-03-01 08:00');

SELECT user_id, plan, updated_at
FROM (SELECT *, ROW_NUMBER() OVER (PARTITION BY user_id ORDER BY updated_at DESC) AS rn FROM raw_events) t
WHERE rn = 1
ORDER BY user_id;
```
This pattern appears in interviews and in real pipelines every week.

## example: Second-highest salary per department
```sql
SELECT department, name, salary
FROM (SELECT *, DENSE_RANK() OVER (PARTITION BY department ORDER BY salary DESC) AS rnk FROM employees) t
WHERE rnk = 2
ORDER BY department;
```
`DENSE_RANK` handles ties sensibly. Departments with a single employee return nothing: ask the interviewer what they expect.

## example: Month-over-month growth with LAG
```sql
WITH m AS (
  SELECT date_trunc('month', o.order_date)::date AS month, SUM(i.quantity * i.unit_price) AS revenue
  FROM orders o JOIN order_items i ON i.order_id = o.order_id
  WHERE o.status <> 'cancelled'
  GROUP BY 1
)
SELECT month, revenue,
       ROUND(100.0 * (revenue - LAG(revenue) OVER (ORDER BY month)) / LAG(revenue) OVER (ORDER BY month), 1) AS pct_change
FROM m ORDER BY month;
```
The first month has no previous month, so its change is `NULL`. State that out loud in an interview.

## example: Turn the checklist into a query
```sql
SELECT skill, importance, my_level, importance - my_level AS gap
FROM (VALUES ('SQL', 5, 4), ('Python', 5, 3), ('AWS (one cloud)', 4, 1),
             ('Data modelling', 4, 2), ('Airflow', 3, 1), ('dbt', 3, 2), ('Spark', 2, 0)) AS s(skill, importance, my_level)
WHERE importance - my_level > 0
ORDER BY gap DESC, importance DESC;
```
Rate yourself honestly (1 to 5) against the postings you tallied; the biggest gaps on high-importance skills are what to study next.

## challenge: easy ordered
Return the `customer_id` and `first_name` of customers who have **never placed an order**, ordered by `customer_id`.

### hint
`WHERE NOT EXISTS (SELECT 1 FROM orders o WHERE o.customer_id = c.customer_id)`, or a `LEFT JOIN ... WHERE o.order_id IS NULL`.

### solution
```sql
SELECT c.customer_id, c.first_name
FROM customers c
LEFT JOIN orders o ON o.customer_id = c.customer_id
WHERE o.order_id IS NULL
ORDER BY c.customer_id;
```

### explain
The LEFT JOIN keeps every customer; those with no matching order have NULL in the order columns. Mateo and Omar are the two customers who never ordered.

## challenge: medium ordered
For each department, return the employee with the **second-highest salary**: `department`, `name`, `salary`. Departments with fewer than two distinct salaries return nothing. Order by `department`.

### hint
`DENSE_RANK() OVER (PARTITION BY department ORDER BY salary DESC)` in a subquery, then keep rank 2.

### solution
```sql
SELECT department, name, salary
FROM (
  SELECT department, name, salary,
         DENSE_RANK() OVER (PARTITION BY department ORDER BY salary DESC) AS rnk
  FROM employees
) t
WHERE rnk = 2
ORDER BY department;
```

### explain
Engineering's second-highest is Aisha Bello, Sales' is Sofia Rossi and Support's is Lucas Martin. Executive has only one person, so it is absent.

## challenge: hard ordered
Month-over-month revenue (quantity × unit_price of **non-cancelled** orders). Return `month` (as text `YYYY-MM`), `revenue`, `prev_revenue` and `pct_change` (percentage change from the previous month, rounded to 1 decimal; NULL for the first month), ordered by month.

### hint
Group by `date_trunc('month', order_date)`, then use `LAG(revenue) OVER (ORDER BY month)` for the previous month, and `to_char(month, 'YYYY-MM')` for the label.

### solution
```sql
WITH m AS (
  SELECT date_trunc('month', o.order_date) AS month, SUM(i.quantity * i.unit_price) AS revenue
  FROM orders o
  JOIN order_items i ON i.order_id = o.order_id
  WHERE o.status <> 'cancelled'
  GROUP BY 1
)
SELECT to_char(month, 'YYYY-MM') AS month,
       revenue,
       LAG(revenue) OVER (ORDER BY month) AS prev_revenue,
       ROUND(100.0 * (revenue - LAG(revenue) OVER (ORDER BY month)) / LAG(revenue) OVER (ORDER BY month), 1) AS pct_change
FROM m
ORDER BY m.month;
```

### explain
`LAG` looks one row back in month order. The first month has nothing before it, so both `prev_revenue` and `pct_change` are NULL. Aggregating first, then applying the window function, is the usual two-step shape.

## quiz
### Which statement about entry-level data engineering jobs is the most accurate?
- [ ] They are plentiful, so any course certificate is enough
- [x] They are competitive; analyst, analytics-engineer and software roles are common routes in, and projects matter more than certificates
- [ ] You must have a PhD
- [ ] Only Spark experience matters
> Honest expectations help you plan: build proof, apply broadly and consider stepping-stone roles.

### What do junior postings most consistently require?
- [ ] Kubernetes and Kafka expertise
- [x] SQL, Python, hands-on experience with one cloud, and data fundamentals
- [ ] Three cloud certifications
- [ ] Machine learning research
> Tally postings in your market to confirm; the core list rarely changes.

### Why prefer one cloud in depth over three superficially?
- [ ] Clouds are identical
- [x] Depth shows you can actually build and operate things, and concepts transfer to other clouds
- [ ] Employers require exactly one
- [ ] It is cheaper
> A single deployed project on one cloud is stronger evidence than a list of logos.

### In the month-over-month query, why is the first month's pct_change NULL?
- [ ] A bug
- [x] LAG has no previous row to return for the first month
- [ ] The first month has no revenue
- [ ] ROUND hides it
> Mention this explicitly in an interview; it shows you notice edge cases.

## mistake: Collecting certificates instead of building
Certificates help structure study and pass keyword filters, but interviewers ask about what you built. Pair every course with a deployed project.

## mistake: Copying the same tutorial project as everyone
Hiring managers see the same taxi-trips pipeline daily. Choose different data, add real problems (late data, duplicates, schema drift) and explain your decisions.

## mistake: Waiting to feel ready before applying
Nobody meets every bullet in a posting. Apply once the core list (SQL, Python, one cloud, one finished project) is solid, and use the feedback from rejections and interviews.

## study
- Collect 15 postings for the roles you want, tally the required skills in a spreadsheet, and compare with the roadmap stages.
- Pick the one project to finish first; write its README and architecture diagram before you start coding.
- Practise one SQL screen problem a day for four weeks, and explain your solution out loud.
- Ask for feedback on your projects from someone working as a data engineer.
- Do the Practice tasks.

## resources
- [DataTalksClub Data Engineering Zoomcamp](https://github.com/DataTalksClub/data-engineering-zoomcamp) — free, project-based course
- [AWS Certified Data Engineer – Associate](https://aws.amazon.com/certification/certified-data-engineer-associate/) — exam guide as a study map
- [DataLemur SQL practice](https://datalemur.com/) — interview-style SQL problems
- [LeetCode Database problems](https://leetcode.com/problemset/database/) — more SQL practice
