id: ml-for-de
title: ML basics for data engineers
level: beginner
summary: Split data by time to avoid leakage, build a tiny model from scratch and read precision and recall.
keywords: machine learning features label train test split leakage precision recall imbalance time split baseline

## explain
A model learns a function from **features** (inputs) to a **label** (the answer). Your job is to hand it data that is honest.

- **Train/test split**: fit on training data, judge on data the model never saw. When rows have time order (events, transactions), split **by time**: train on the past, test on the future. A random split lets the model peek at the future.
- **Data leakage**: a feature that contains information from after the prediction moment (for example "refund_issued" when predicting churn). It gives wonderful test scores and useless production behaviour.
- **Class imbalance**: if 1% of rows are fraud, predicting "never fraud" is 99% accurate. Use **precision** (of predicted positives, how many are right) and **recall** (of real positives, how many found).
- **Baseline first**: compare against a trivial rule (last value, majority class) before anything fancy.

## analogy
Studying for an exam with the exam paper in your hands gives a perfect score and teaches you nothing. Leakage is handing the model the exam paper.

## realWorld
A churn model scored 98% in testing because a feature `account_closed_date` was filled for churned users. In production that column is empty at prediction time and the model collapses. Reviewing every feature for "do we know this at prediction time?" prevents it.

## takeaways
- Split by time when order matters.
- Every feature must be available at prediction time.
- Accuracy lies on imbalanced data; use precision and recall.
- Always beat a simple baseline first.

## example: Time-based split
```python
rows = [{"day": d, "y": d % 2} for d in range(1, 11)]
cut = 8
train = [r for r in rows if r["day"] <= cut]
test = [r for r in rows if r["day"] > cut]
print(len(train), len(test), max(r["day"] for r in train) < min(r["day"] for r in test))
```
Everything in the test set is strictly later than everything in the training set.

## example: Precision and recall by hand
```python
actual = [1, 0, 0, 1, 1, 0, 0, 0, 1, 0]
pred   = [1, 0, 1, 1, 0, 0, 0, 0, 1, 0]
tp = sum(a == 1 and p == 1 for a, p in zip(actual, pred))
fp = sum(a == 0 and p == 1 for a, p in zip(actual, pred))
fn = sum(a == 1 and p == 0 for a, p in zip(actual, pred))
print("precision", round(tp / (tp + fp), 2), "recall", round(tp / (tp + fn), 2))
```
Precision penalises false alarms; recall penalises missed cases.

## example: Why accuracy fools you
```python
actual = [1] * 10 + [0] * 990
pred = [0] * 1000
accuracy = sum(a == p for a, p in zip(actual, pred)) / len(actual)
recall = sum(a == 1 and p == 1 for a, p in zip(actual, pred)) / sum(actual)
print(accuracy, recall)
```
99% accuracy and 0% recall: the model never catches a single positive.

## challenge: easy
Compute `tp`, `fp`, `fn` and set `f1` = harmonic mean of precision and recall rounded to 3 decimals.

### starter
```python
actual = [1, 1, 0, 0, 1, 0, 1, 0]
pred = [1, 0, 0, 1, 1, 0, 1, 0]
```

### hint
`f1 = 2 * p * r / (p + r)`.

### solution
```python
actual = [1, 1, 0, 0, 1, 0, 1, 0]
pred = [1, 0, 0, 1, 1, 0, 1, 0]
tp = sum(a == 1 and p == 1 for a, p in zip(actual, pred))
fp = sum(a == 0 and p == 1 for a, p in zip(actual, pred))
fn = sum(a == 1 and p == 0 for a, p in zip(actual, pred))
prec, rec = tp / (tp + fp), tp / (tp + fn)
f1 = round(2 * prec * rec / (prec + rec), 3)
```

### check
```python
print(f1)
```

### explain
F1 is high only when both precision and recall are high.

## challenge: medium
Write `time_split(rows, cutoff)` returning `(train, test)` where train rows have `ts <= cutoff` and test rows have `ts > cutoff`. Set `r` = the sizes `(len(train), len(test))` for the sample rows with cutoff 5.

### starter
```python
rows = [{"ts": t, "y": t % 3} for t in [3, 9, 1, 7, 5, 2, 8, 4, 6]]
```

### hint
Two list comprehensions on `ts`; do not assume the rows are sorted.

### solution
```python
rows = [{"ts": t, "y": t % 3} for t in [3, 9, 1, 7, 5, 2, 8, 4, 6]]
def time_split(rows, cutoff):
    return [r for r in rows if r["ts"] <= cutoff], [r for r in rows if r["ts"] > cutoff]
train, test = time_split(rows, 5)
r = (len(train), len(test))
```

### check
```python
print(r)
```

### explain
Splitting by a timestamp column works even when the data arrives out of order.

## quiz
### What is data leakage?
- [ ] Losing rows during a load
- [x] A feature containing information not available at prediction time
- [ ] A security breach
- [ ] Duplicate rows
> It inflates test scores but fails in production.

### With 1% positives, why is accuracy misleading?
- [ ] It is hard to compute
- [x] Always predicting the majority class is 99% accurate yet useless
- [ ] It ignores negatives
- [ ] It needs probabilities
> Use precision and recall.

## mistake: Random split on time-ordered data
The model trains on the future of the test rows. Split by time.

## mistake: Computing normalisation or encodings on the full dataset
Statistics from test rows leak into training. Fit transforms on training data only.

## study
- Audit a dataset's columns and mark each as "known at prediction time" or not.
- Build a majority-class baseline and record its precision and recall.

## resources
- [scikit-learn: common pitfalls](https://scikit-learn.org/stable/common_pitfalls.html) — leakage and more
- [Google ML Crash Course](https://developers.google.com/machine-learning/crash-course) — free
