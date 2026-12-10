id: certs
title: Certifications: how to prepare
level: intermediate
summary: Plan certification study, and practise the exam-style SQL and concepts that cloud and warehouse exams test.
keywords: certification aws data engineer gcp professional data engineer azure dp-203 fabric snowflake databricks exam study plan

## explain
Certifications help most early in a career or when changing cloud/tool: they give structure and a signal to recruiters. They do not replace projects.

### Common ones for data engineers
- **AWS Certified Data Engineer – Associate**, AWS Solutions Architect – Associate.
- **Google Professional Data Engineer**.
- **Microsoft Azure Data Engineer** (and Fabric data engineer certifications; check the current exam list since Microsoft retires and replaces exams).
- **Databricks Data Engineer Associate/Professional**, **Snowflake SnowPro Core**.
- **Terraform Associate**, **CKA/CKAD** (Kubernetes) for platform skills.

### How to prepare
1. Read the official **exam guide** and domain weights; study in proportion.
2. Learn with the provider's free tier; **do hands-on labs**: scenario questions test judgment learned by doing.
3. Take reputable **practice exams** to find weak domains; review every wrong answer.
4. Learn the **decision rules** (which service for which need, cost and security defaults).
5. Schedule the exam to create a deadline; re-check current fees and rules on the vendor's site.

Warehouse exams include SQL questions; below you practise the types they like: window functions, conditional aggregation and set logic.

## analogy
A certification is a driving licence: it shows you know the rules, not that you are a great driver; experience does that.

## realWorld
Many consulting and enterprise teams require a cloud certification; startups mostly ask for projects. Choose according to the roles you target.

## takeaways
- Certifications complement, not replace, projects.
- Follow the exam guide and weights.
- Hands-on practice beats memorisation.
- One cloud certification matching your target stack is usually enough to start.

## example: Exam-style: conditional aggregation
```sql
SELECT status,
       COUNT(*) AS orders,
       ROUND(100.0 * COUNT(*) / SUM(COUNT(*)) OVER (), 1) AS pct
FROM orders GROUP BY status ORDER BY orders DESC, status;
```
Aggregating over an aggregate with a window function is a frequent exam pattern.

## example: Exam-style: running total
```sql
SELECT order_date, COUNT(*) AS orders,
       SUM(COUNT(*)) OVER (ORDER BY order_date) AS cumulative_orders
FROM orders GROUP BY order_date ORDER BY order_date LIMIT 5;
```
Cumulative metrics come up in almost every analytics exam.

## example: Exam-style: set logic
```sql
SELECT customer_id FROM customers
EXCEPT
SELECT customer_id FROM orders
ORDER BY 1;
```
`EXCEPT` returns customers who never ordered: another way to express an anti-join.

## challenge: easy ordered
Return the percentage (1 decimal) of orders with status `'delivered'` as `pct_delivered`.

### solution
```sql
SELECT ROUND(100.0 * COUNT(*) FILTER (WHERE status = 'delivered') / COUNT(*), 1) AS pct_delivered FROM orders;
```

## challenge: medium ordered
For each `department` in `employees` return `employee_count` and the department's share of total salary as `pct_of_payroll` (1 decimal), ordered by department.

### solution
```sql
SELECT department, COUNT(*) AS employee_count,
       ROUND(100.0 * SUM(salary) / SUM(SUM(salary)) OVER (), 1) AS pct_of_payroll
FROM employees GROUP BY department ORDER BY department;
```

## quiz
### What should drive your exam study?
- [ ] Random videos
- [x] The official exam guide and domain weights
- [ ] Only dumps of questions
- [ ] Only the newest feature
> Official objectives define what is tested.

### Do certifications replace projects?
- [ ] Yes
- [x] No, they complement them
- [ ] Only for juniors
- [ ] Only in the cloud
> Projects show applied skill.

## mistake: Memorising practice-exam answers
Questions change and you learn nothing. Understand why each answer is right.

## mistake: Collecting many certifications
Depth in one stack and real projects beat a long list of badges.

## study
- Choose one certification matching your target employers and download its exam guide.
- Build a 6-week plan with weekly domains and one hands-on lab each.

## resources
- [AWS Certified Data Engineer – Associate](https://aws.amazon.com/certification/certified-data-engineer-associate/) — exam guide
- [Google Professional Data Engineer](https://cloud.google.com/learn/certification/data-engineer) — exam guide
