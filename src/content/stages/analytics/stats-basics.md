id: stats-basics
title: Descriptive statistics for data work
level: beginner
summary: Compute mean, median, standard deviation and percentiles, and see why outliers and skew change which number you should report.
keywords: statistics mean median mode variance standard deviation percentile iqr outlier skew p95 correlation

## explain
Before you trust a table, **describe** it. A few numbers tell you most of the story.

- **Mean**: the sum divided by the count. One huge value drags it.
- **Median**: the middle value when sorted. Robust to outliers.
- **Standard deviation**: the typical distance from the mean. Variance is its square.
- **Percentiles**: p50 is the median, p95 means 95% of values are at or below it. Latency, revenue and session length are skewed to the right, so engineers quote p50, p95 and p99 rather than the mean.
- **IQR rule**: values below Q1 - 1.5*IQR or above Q3 + 1.5*IQR are flagged as outliers (IQR = Q3 - Q1).
- **Correlation** measures how two columns move together from -1 to 1. It never proves one causes the other.

Use a sample standard deviation (divide by n-1) when your data is a sample of a larger population; `statistics.stdev` does this and `statistics.pstdev` divides by n.

## analogy
The mean is the balance point of a seesaw: one heavy kid far from the middle moves it a lot. The median is simply the kid standing in the middle of the line.

## realWorld
A support team reports "average response time 4 minutes", but the p95 is 55 minutes. A few very slow tickets are hidden by the mean. Dashboards for latency and cost should always show percentiles.

## takeaways
- Report the median or percentiles for skewed data, not only the mean.
- Standard deviation measures spread; use n-1 for samples.
- The IQR rule is a quick, assumption-free outlier flag.
- Correlation is not causation.

## example: Mean versus median with an outlier
```python
import statistics as st
latency_ms = [120, 130, 125, 140, 135, 128, 9000]
print("mean  ", round(st.mean(latency_ms), 1))
print("median", st.median(latency_ms))
print("stdev ", round(st.stdev(latency_ms), 1))
```
One bad request drags the mean to almost 1,400 ms (about 1,397) while the median stays at 130 ms.

## example: Percentiles and the IQR outlier rule
```python
import statistics as st
data = [12, 14, 15, 15, 16, 17, 18, 19, 21, 22, 23, 95]
q1, q2, q3 = st.quantiles(data, n=4, method="inclusive")
iqr = q3 - q1
low, high = q1 - 1.5 * iqr, q3 + 1.5 * iqr
print("quartiles", q1, q2, q3)
print("fences", low, high)
print("outliers", [x for x in data if x < low or x > high])
```
`method="inclusive"` treats the data as the full population of interest; either method is valid if you state it.

## example: Correlation by hand
```python
import statistics as st
ads = [1, 2, 3, 4, 5, 6]
sales = [10, 12, 15, 15, 19, 22]
mx, my = st.mean(ads), st.mean(sales)
cov = sum((x - mx) * (y - my) for x, y in zip(ads, sales))
r = cov / (sum((x - mx) ** 2 for x in ads) * sum((y - my) ** 2 for y in sales)) ** 0.5
print(round(r, 3), round(st.correlation(ads, sales), 3))
```
Both lines print the same number: the hand-written formula matches `statistics.correlation`.

## challenge: easy
Given `values`, set `mean_v`, `median_v` (both rounded to 2 decimals) and `spread` = the sample standard deviation rounded to 2 decimals.

### starter
```python
import statistics as st
values = [4, 8, 15, 16, 23, 42]
```

### hint
`st.mean`, `st.median`, `st.stdev`, and `round(x, 2)`.

### solution
```python
import statistics as st
values = [4, 8, 15, 16, 23, 42]
mean_v = round(st.mean(values), 2)
median_v = round(st.median(values), 2)
spread = round(st.stdev(values), 2)
```

### check
```python
print(mean_v, median_v, spread)
```

### explain
The mean (18) is above the median (15.5) because the 42 pulls it up.

## challenge: medium
Write `outliers(data)` that returns the sorted list of values outside the 1.5*IQR fences, using `statistics.quantiles(data, n=4, method="inclusive")`. Set `r = outliers(sample)`.

### starter
```python
import statistics as st
sample = [10, 11, 12, 12, 13, 13, 14, 14, 15, 60, -20]
```

### hint
Compute q1 and q3, then `iqr = q3 - q1`, then filter.

### solution
```python
import statistics as st
sample = [10, 11, 12, 12, 13, 13, 14, 14, 15, 60, -20]
def outliers(data):
    q1, _, q3 = st.quantiles(data, n=4, method="inclusive")
    iqr = q3 - q1
    lo, hi = q1 - 1.5 * iqr, q3 + 1.5 * iqr
    return sorted(x for x in data if x < lo or x > hi)
r = outliers(sample)
```

### check
```python
print(r)
```

### explain
This is the rule box plots use to draw dots beyond the whiskers.

## quiz
### Which statistic is most robust to a single extreme value?
- [ ] Mean
- [x] Median
- [ ] Variance
- [ ] Range
> The median depends only on the middle of the sorted data.

### Why do teams quote p95 and p99 latency?
- [ ] They are easier to compute
- [x] Skewed data has a long tail that the mean hides
- [ ] They are always smaller than the mean
- [ ] They remove all outliers
> Tail behaviour is what slow users actually feel.

### Two columns have correlation 0.9. What can you conclude?
- [ ] One causes the other
- [x] They tend to move together; causation needs more evidence
- [ ] They are identical
- [ ] The data is clean
> Confounders and coincidence also create correlation.

## mistake: Reporting only the average
For skewed data the mean hides the tail. Show the median and p95 as well.

## mistake: Using population stdev on a sample
`pstdev` underestimates spread for samples. Use `stdev` (n-1) unless you really have the whole population.

## study
- Pull one numeric column from a real table and write its mean, median, p95 and outlier count.
- Plot a histogram of it and decide which summary describes it best.

## resources
- [Python statistics module](https://docs.python.org/3/library/statistics.html) — official
- [Khan Academy statistics](https://www.khanacademy.org/math/statistics-probability) — free course
