id: soft-skills
title: Communication & working with stakeholders
level: beginner
summary: Turn vague business questions into precise metric definitions, and see how one word ("active") changes the answer.
keywords: communication stakeholders requirements metric definition active customer ambiguity documentation estimation collaboration

## explain
Data engineering is a team sport. Technical skill gets pipelines built; communication gets the **right** pipelines built.

### Practices that matter
- **Clarify the question**: "How many customers do we have?" → active in the last 30 days? with a paid order? including cancelled? A precise definition prevents rework.
- **Write down definitions** (a metric dictionary) and put them in the catalog and code comments.
- **Say what you know and do not know**; give estimates as ranges and update early when they slip.
- **Explain to the audience**: business impact for managers, trade-offs for peers, details for engineers.
- **Document decisions** (short design docs, ADRs) and write runbooks.
- **Give and receive review kindly**; ask for context rather than assuming mistakes.
- **Handle incidents calmly**: communicate status early, blameless postmortems.
- **Say no with options**: "I can do A this week, B needs two more weeks."

You will see why definitions matter by computing one metric under three plausible definitions.

## analogy
A recipe that says "bake until done" works only if both cooks agree what "done" means.

## realWorld
Finance and marketing reported different "customer counts" for months because each defined "customer" differently. One shared, documented definition ended the argument.

## takeaways
- Ask clarifying questions before building.
- Write metric definitions down and share them.
- Communicate early, honestly and at the right level.
- Document decisions and make incidents blameless.

## example: Several definitions of "active customer"
```sql
SELECT
  (SELECT COUNT(DISTINCT customer_id) FROM orders) AS ordered_ever,
  (SELECT COUNT(DISTINCT customer_id) FROM orders WHERE status <> 'cancelled') AS ordered_not_cancelled,
  (SELECT COUNT(DISTINCT customer_id) FROM orders WHERE status = 'delivered') AS has_delivered_order,
  (SELECT COUNT(*) FROM customers) AS all_customers;
```
Four plausible answers to "how many customers?": agree on the definition before reporting a number.

## example: Make the definition explicit in code
```sql
CREATE TEMP VIEW active_customers AS
-- Definition (v1, agreed with Finance): customer with at least one non-cancelled order
SELECT DISTINCT customer_id FROM orders WHERE status <> 'cancelled';
SELECT COUNT(*) AS active_customers FROM active_customers;
```
A named view with a comment is both documentation and a single source of truth.

## example: Reconcile two teams' numbers
```sql
WITH finance AS (SELECT COUNT(DISTINCT customer_id) AS n FROM orders WHERE status = 'delivered'),
     marketing AS (SELECT COUNT(DISTINCT customer_id) AS n FROM orders)
SELECT f.n AS finance_count, m.n AS marketing_count, m.n - f.n AS difference FROM finance f, marketing m;
```
Showing exactly where two numbers differ turns an argument into a conversation about definitions.

## challenge: easy ordered
Return the number of customers who have **at least one delivered order** as `n`.

### solution
```sql
SELECT COUNT(DISTINCT customer_id) AS n FROM orders WHERE status = 'delivered';
```

## challenge: medium ordered
Return the **repeat customers** (two or more non-cancelled orders): `customer_id`, `orders`, ordered by customer_id.

### solution
```sql
SELECT customer_id, COUNT(*) AS orders FROM orders WHERE status <> 'cancelled'
GROUP BY customer_id HAVING COUNT(*) >= 2 ORDER BY customer_id;
```

## quiz
### What should you do before building a report for a vague request?
- [ ] Start coding
- [x] Clarify definitions and the decision the report supports
- [ ] Ask for a bigger deadline
- [ ] Copy an old report
> Precision up front prevents rework.

### What is a blameless postmortem?
- [ ] Hiding mistakes
- [x] Reviewing an incident to fix systems and processes, not to blame people
- [ ] A meeting with no notes
- [ ] A legal document
> It encourages honest reporting and learning.

## mistake: Silent delays
Surprises erode trust. Report slipping estimates early with options.

## mistake: Undocumented metric changes
Numbers jump and nobody knows why. Version definitions and announce changes.

## study
- Write a one-page metric dictionary for five metrics of a project.
- Practise explaining a pipeline failure to a non-technical manager in three sentences.

## resources
- [Google SRE: postmortem culture](https://sre.google/sre-book/postmortem-culture/) — blameless reviews
- [Architecture decision records](https://adr.github.io/) — document decisions
