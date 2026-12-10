id: ab-testing
title: A/B testing and significance
level: intermediate
summary: Run a two-proportion z-test, plan sample size and catch broken randomisation with a sample-ratio check.
keywords: ab test experiment p-value z-test confidence interval sample size power srm sample ratio mismatch conversion significance

## explain
An **A/B test** randomly assigns users to control (A) and treatment (B) and compares a metric such as conversion rate.

### The z-test for two proportions
With conversions `x1/n1` and `x2/n2`:
1. pooled rate `p = (x1 + x2) / (n1 + n2)`
2. standard error `se = sqrt(p(1-p)(1/n1 + 1/n2))`
3. `z = (p2 - p1) / se`
4. two-sided p-value = `2 * (1 - Phi(|z|))`, where Phi is the normal CDF, available as `0.5 * (1 + erf(z / sqrt(2)))`.

A small p-value (commonly below 0.05) means a difference this large would be rare if there were no real effect. It is **not** the probability that B is better.

### Plan before you run
Decide the metric, the minimum detectable effect and the **sample size** in advance. For a baseline rate `p`, a relative-or-absolute lift and 5% significance with 80% power, the standard formula per group is about `n = 2 * (1.96 + 0.84)^2 * p(1-p) / delta^2` (delta = absolute difference you want to detect).

### Guardrails
- **Peeking**: stopping the moment p < 0.05 inflates false positives.
- **Multiple comparisons**: testing 20 metrics will show one "significant" by chance.
- **Sample ratio mismatch (SRM)**: a 50/50 split that arrives 52/48 on large traffic signals a logging or assignment bug. Check it with a chi-square or z-test before reading results.

## analogy
Flip a coin 100 times and see 58 heads. Is it biased? The test tells you how surprising 58 is for a fair coin. An experiment is the same question with two coins.

## realWorld
A checkout redesign shows a 0.4 point lift, but the experiment stopped after two days when the dashboard first turned green. A properly sized test over full weekly cycles shows the lift is within noise, saving an expensive rollout.

## takeaways
- p-value is how surprising the data is if there is no effect, nothing more.
- Fix the sample size and the metric before you start.
- Do not peek, and correct for many metrics.
- Check the split ratio first (SRM).

## example: Two-proportion z-test
```python
import math
def phi(z):
    return 0.5 * (1 + math.erf(z / math.sqrt(2)))
def ztest(x1, n1, x2, n2):
    p1, p2 = x1 / n1, x2 / n2
    p = (x1 + x2) / (n1 + n2)
    se = math.sqrt(p * (1 - p) * (1 / n1 + 1 / n2))
    z = (p2 - p1) / se
    return round(z, 3), round(2 * (1 - phi(abs(z))), 4)
print(ztest(200, 5000, 250, 5000))
print(ztest(200, 5000, 210, 5000))
```
The first lift (4.0% to 5.0%) is significant; the second (4.0% to 4.2%) is not.

## example: Required sample size
```python
import math
def n_per_group(p, delta, z_alpha=1.96, z_beta=0.84):
    return math.ceil(2 * (z_alpha + z_beta) ** 2 * p * (1 - p) / delta ** 2)
print(n_per_group(0.04, 0.01))
print(n_per_group(0.04, 0.005))
```
Halving the effect you want to detect roughly quadruples the sample you need. This is an approximation; use a proper power calculator for important decisions.

## example: Sample ratio mismatch check
```python
import math
def srm_z(n_a, n_b):
    n = n_a + n_b
    return round((n_a - n / 2) / math.sqrt(n * 0.25), 2)
print(srm_z(50100, 49900))
print(srm_z(52000, 48000))
```
A z beyond about 3 for an intended 50/50 split means something is wrong with assignment or logging, so distrust the results.

## challenge: easy
Compute `lift` = (p2 - p1) in percentage points rounded to 2 decimals, for control 480/12000 and treatment 540/12000.

### hint
Rates are `x / n`; multiply the difference by 100.

### solution
```python
p1, p2 = 480 / 12000, 540 / 12000
lift = round((p2 - p1) * 100, 2)
```

### check
```python
print(lift)
```

### explain
Absolute lift in percentage points is easier to reason about than relative lift.

## challenge: medium
Write `ztest(x1, n1, x2, n2)` returning the two-sided p-value rounded to 4 decimals (pooled standard error). Set `r = [ztest(100, 2000, 130, 2000), ztest(100, 2000, 104, 2000)]`.

### hint
Use `math.erf` for the normal CDF: `0.5 * (1 + math.erf(z / math.sqrt(2)))`.

### solution
```python
import math
def ztest(x1, n1, x2, n2):
    p1, p2 = x1 / n1, x2 / n2
    p = (x1 + x2) / (n1 + n2)
    se = math.sqrt(p * (1 - p) * (1 / n1 + 1 / n2))
    z = (p2 - p1) / se
    cdf = 0.5 * (1 + math.erf(abs(z) / math.sqrt(2)))
    return round(2 * (1 - cdf), 4)
r = [ztest(100, 2000, 130, 2000), ztest(100, 2000, 104, 2000)]
```

### check
```python
print(r)
```

### explain
The larger lift gives a p-value below 0.05; the tiny one does not.

## quiz
### What does a p-value of 0.03 mean?
- [ ] There is a 97% chance B is better
- [x] If there were no real effect, data this extreme would occur about 3% of the time
- [ ] The effect is 3% large
- [ ] The test is invalid
> It describes the data under the null hypothesis.

### Why is peeking and stopping at the first p < 0.05 a problem?
- [ ] It makes the test slower
- [x] Repeated looks inflate the false-positive rate
- [ ] It changes the metric
- [ ] It lowers the sample size
> Use a fixed horizon or a sequential method designed for it.

### A 50/50 test shows 52/48 on 100,000 users. What do you do first?
- [ ] Ship the winner
- [x] Investigate a sample ratio mismatch before trusting results
- [ ] Ignore it
- [ ] Double the traffic
> The split is far from chance at that size.

## mistake: Reading p-value as the chance the variant wins
It is a statement about the data given no effect, not about which variant is better.

## mistake: Testing many metrics and reporting the winner
Pick one primary metric in advance or adjust for multiple comparisons.

## study
- Simulate 1,000 A/A tests (no real difference) and count how many give p < 0.05; it should be about 5%.
- Read the SRM section of "Trustworthy Online Controlled Experiments".

## resources
- [Trustworthy Online Controlled Experiments](https://experimentguide.com/) — the standard book
- [Evan Miller sample size calculator](https://www.evanmiller.org/ab-testing/sample-size.html) — free tool
