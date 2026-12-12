### rust: reorder, 100 items, 1 live root(s), 100000 steps

Parsed trees before any rebuild: 0.09 MiB of chunks. One dense live set: 0.00 MiB. Peak built bytes: 0.14 MiB, 226.7× dense. 53 µs a step.

| step | built chunks MiB | ÷ dense | built counts MiB | live entries |
|---|---|---|---|---|
| 10000 | 0.07 | 119.4 | 0.01 | 3 |
| 20000 | 0.07 | 119.4 | 0.01 | 3 |
| 30000 | 0.07 | 119.4 | 0.01 | 3 |
| 40000 | 0.07 | 119.4 | 0.01 | 3 |
| 50000 | 0.07 | 119.4 | 0.01 | 3 |
| 60000 | 0.07 | 119.4 | 0.01 | 3 |
| 70000 | 0.07 | 119.4 | 0.01 | 3 |
| 80000 | 0.07 | 119.4 | 0.01 | 3 |
| 90000 | 0.07 | 119.4 | 0.01 | 3 |
| 100000 | 0.07 | 119.4 | 0.01 | 3 |

### rust: edit, 100 items, 1 live root(s), 100000 steps

Parsed trees before any rebuild: 0.09 MiB of chunks. One dense live set: 0.01 MiB. Peak built bytes: 0.72 MiB, 76.8× dense. 43 µs a step.

| step | built chunks MiB | ÷ dense | built counts MiB | live entries |
|---|---|---|---|---|
| 10000 | 0.59 | 62.9 | 0.03 | 303 |
| 20000 | 0.53 | 55.9 | 0.03 | 303 |
| 30000 | 0.59 | 62.9 | 0.03 | 303 |
| 40000 | 0.53 | 55.9 | 0.03 | 303 |
| 50000 | 0.66 | 69.8 | 0.04 | 303 |
| 60000 | 0.59 | 62.9 | 0.03 | 303 |
| 70000 | 0.53 | 55.9 | 0.03 | 303 |
| 80000 | 0.53 | 55.9 | 0.03 | 303 |
| 90000 | 0.59 | 62.9 | 0.03 | 303 |
| 100000 | 0.53 | 55.9 | 0.03 | 303 |

### rust: edit, 100 items, 100 live root(s), 400000 steps

Parsed trees before any rebuild: 3.29 MiB of chunks. One dense live set: 0.94 MiB. Peak built bytes: 55.01 MiB, 58.4× dense. 60 µs a step.

| step | built chunks MiB | ÷ dense | built counts MiB | live entries |
|---|---|---|---|---|
| 40000 | 19.85 | 21.1 | 0.92 | 29730 |
| 80000 | 39.23 | 41.6 | 1.80 | 30291 |
| 120000 | 51.93 | 55.1 | 2.37 | 30300 |
| 160000 | 54.03 | 57.3 | 2.47 | 30300 |
| 200000 | 53.44 | 56.7 | 2.44 | 30300 |
| 240000 | 53.83 | 57.1 | 2.46 | 30300 |
| 280000 | 53.96 | 57.3 | 2.47 | 30300 |
| 320000 | 54.55 | 57.9 | 2.49 | 30300 |
| 360000 | 54.03 | 57.3 | 2.47 | 30300 |
| 400000 | 54.75 | 58.1 | 2.50 | 30300 |

### rust: edit, 1000 items, 1 live root(s), 20000 steps

Parsed trees before any rebuild: 0.38 MiB of chunks. One dense live set: 0.09 MiB. Peak built bytes: 28.22 MiB, 309.2× dense. 366 µs a step.

| step | built chunks MiB | ÷ dense | built counts MiB | live entries |
|---|---|---|---|---|
| 2000 | 8.46 | 92.7 | 0.34 | 2595 |
| 4000 | 16.58 | 181.7 | 0.65 | 2958 |
| 6000 | 23.02 | 252.2 | 0.90 | 2994 |
| 8000 | 26.59 | 291.4 | 1.04 | 3000 |
| 10000 | 26.92 | 295.0 | 1.05 | 3000 |
| 12000 | 26.27 | 287.9 | 1.02 | 3003 |
| 14000 | 27.05 | 296.4 | 1.05 | 3003 |
| 16000 | 28.15 | 308.5 | 1.10 | 3003 |
| 18000 | 26.79 | 293.6 | 1.04 | 3003 |
| 20000 | 27.50 | 301.4 | 1.07 | 3003 |

### rust: edit, 1000 items, 1 live root(s), 20000 steps, every item rebuilt before the first step

Parsed trees before any rebuild: 0.38 MiB of chunks. One dense live set: 0.09 MiB. Peak built bytes: 14.50 MiB, 158.9× dense. 352 µs a step.

| step | built chunks MiB | ÷ dense | built counts MiB | live entries |
|---|---|---|---|---|
| 2000 | 8.26 | 90.5 | 0.33 | 3003 |
| 4000 | 12.88 | 141.1 | 0.51 | 3003 |
| 6000 | 13.33 | 146.1 | 0.52 | 3003 |
| 8000 | 13.98 | 153.2 | 0.55 | 3003 |
| 10000 | 13.79 | 151.1 | 0.54 | 3003 |
| 12000 | 12.62 | 138.3 | 0.50 | 3003 |
| 14000 | 13.40 | 146.8 | 0.53 | 3003 |
| 16000 | 14.11 | 154.7 | 0.56 | 3003 |
| 18000 | 13.59 | 149.0 | 0.54 | 3003 |
| 20000 | 13.92 | 152.5 | 0.55 | 3003 |

### rust: keep, 100 items, 1 live root(s), 20000 steps

Parsed trees before any rebuild: 0.09 MiB of chunks. One dense live set: 0.01 MiB. Peak built bytes: 9.76 MiB, 1035.5× dense. 45 µs a step.

| step | built chunks MiB | ÷ dense | built counts MiB | live entries |
|---|---|---|---|---|
| 2000 | 0.99 | 104.6 | 0.05 | 8200 |
| 4000 | 1.97 | 208.8 | 0.10 | 16200 |
| 6000 | 2.95 | 313.0 | 0.14 | 24200 |
| 8000 | 3.93 | 417.2 | 0.19 | 32200 |
| 10000 | 4.91 | 521.4 | 0.23 | 40200 |
| 12000 | 5.90 | 625.6 | 0.27 | 48200 |
| 14000 | 6.81 | 722.9 | 0.32 | 56200 |
| 16000 | 7.79 | 827.1 | 0.36 | 64200 |
| 18000 | 8.78 | 931.3 | 0.40 | 72200 |
| 20000 | 9.76 | 1035.5 | 0.45 | 80200 |

### rust: edit, 300 items, 1 live root(s), 20000 steps

Parsed trees before any rebuild: 0.16 MiB of chunks. One dense live set: 0.03 MiB. Peak built bytes: 3.65 MiB, 129.5× dense. 105 µs a step.

| step | built chunks MiB | ÷ dense | built counts MiB | live entries |
|---|---|---|---|---|
| 2000 | 2.61 | 92.5 | 0.11 | 903 |
| 4000 | 3.33 | 117.9 | 0.14 | 903 |
| 6000 | 3.26 | 115.6 | 0.14 | 903 |
| 8000 | 3.33 | 117.9 | 0.14 | 903 |
| 10000 | 3.39 | 120.2 | 0.15 | 903 |
| 12000 | 3.26 | 115.6 | 0.14 | 903 |
| 14000 | 3.07 | 108.7 | 0.13 | 903 |
| 16000 | 3.46 | 122.6 | 0.15 | 903 |
| 18000 | 3.46 | 122.6 | 0.15 | 903 |
| 20000 | 3.39 | 120.2 | 0.15 | 903 |

### rust: edit, 3000 items, 1 live root(s), 40000 steps

Parsed trees before any rebuild: 1.00 MiB of chunks. One dense live set: 0.27 MiB. Peak built bytes: 178.17 MiB, 657.4× dense. 1356 µs a step.

| step | built chunks MiB | ÷ dense | built counts MiB | live entries |
|---|---|---|---|---|
| 4000 | 52.00 | 191.9 | 1.99 | 6705 |
| 8000 | 101.83 | 375.7 | 3.88 | 8421 |
| 12000 | 140.03 | 516.7 | 5.33 | 8874 |
| 16000 | 161.79 | 597.0 | 6.16 | 8961 |
| 20000 | 170.44 | 628.8 | 6.49 | 8994 |
| 24000 | 172.97 | 638.2 | 6.58 | 9003 |
| 28000 | 176.09 | 649.7 | 6.70 | 9003 |
| 32000 | 177.19 | 653.8 | 6.74 | 9003 |
| 36000 | 177.52 | 655.0 | 6.76 | 9003 |
| 40000 | 177.00 | 653.1 | 6.74 | 9003 |

### python: reorder, 100 items, 1 live root(s), 100000 steps

Parsed trees before any rebuild: 0.09 MiB of chunks. One dense live set: 0.00 MiB. Peak built bytes: 0.14 MiB, 226.7× dense. 61 µs a step.

| step | built chunks MiB | ÷ dense | built counts MiB | live entries |
|---|---|---|---|---|
| 10000 | 0.07 | 119.4 | 0.01 | 3 |
| 20000 | 0.07 | 119.4 | 0.01 | 3 |
| 30000 | 0.07 | 119.4 | 0.01 | 3 |
| 40000 | 0.07 | 119.4 | 0.01 | 3 |
| 50000 | 0.07 | 119.4 | 0.01 | 3 |
| 60000 | 0.07 | 119.4 | 0.01 | 3 |
| 70000 | 0.07 | 119.4 | 0.01 | 3 |
| 80000 | 0.07 | 119.4 | 0.01 | 3 |
| 90000 | 0.07 | 119.4 | 0.01 | 3 |
| 100000 | 0.07 | 119.4 | 0.01 | 3 |

### python: edit, 100 items, 1 live root(s), 100000 steps

Parsed trees before any rebuild: 0.09 MiB of chunks. One dense live set: 0.01 MiB. Peak built bytes: 0.72 MiB, 76.6× dense. 39 µs a step.

| step | built chunks MiB | ÷ dense | built counts MiB | live entries |
|---|---|---|---|---|
| 10000 | 0.66 | 69.7 | 0.04 | 303 |
| 20000 | 0.53 | 55.8 | 0.03 | 303 |
| 30000 | 0.53 | 55.8 | 0.03 | 303 |
| 40000 | 0.53 | 55.8 | 0.03 | 303 |
| 50000 | 0.66 | 69.7 | 0.04 | 303 |
| 60000 | 0.53 | 55.8 | 0.03 | 303 |
| 70000 | 0.53 | 55.8 | 0.03 | 303 |
| 80000 | 0.53 | 55.8 | 0.03 | 303 |
| 90000 | 0.59 | 62.7 | 0.03 | 303 |
| 100000 | 0.53 | 55.8 | 0.03 | 303 |

### python: edit, 100 items, 100 live root(s), 400000 steps

Parsed trees before any rebuild: 5.21 MiB of chunks. One dense live set: 0.94 MiB. Peak built bytes: 54.17 MiB, 57.3× dense. 54 µs a step.

| step | built chunks MiB | ÷ dense | built counts MiB | live entries |
|---|---|---|---|---|
| 40000 | 19.40 | 20.5 | 0.90 | 29730 |
| 80000 | 38.32 | 40.6 | 1.76 | 30291 |
| 120000 | 51.42 | 54.4 | 2.36 | 30300 |
| 160000 | 53.77 | 56.9 | 2.47 | 30300 |
| 200000 | 53.05 | 56.2 | 2.43 | 30300 |
| 240000 | 52.60 | 55.7 | 2.41 | 30300 |
| 280000 | 53.12 | 56.2 | 2.44 | 30300 |
| 320000 | 54.04 | 57.2 | 2.48 | 30300 |
| 360000 | 52.79 | 55.9 | 2.42 | 30300 |
| 400000 | 54.17 | 57.3 | 2.48 | 30300 |

### python: edit, 1000 items, 1 live root(s), 20000 steps

Parsed trees before any rebuild: 0.53 MiB of chunks. One dense live set: 0.08 MiB. Peak built bytes: 28.02 MiB, 335.7× dense. 349 µs a step.

| step | built chunks MiB | ÷ dense | built counts MiB | live entries |
|---|---|---|---|---|
| 2000 | 8.26 | 99.0 | 0.33 | 2595 |
| 4000 | 16.39 | 196.3 | 0.64 | 2958 |
| 6000 | 23.08 | 276.6 | 0.90 | 2994 |
| 8000 | 26.53 | 317.8 | 1.03 | 3000 |
| 10000 | 26.92 | 322.5 | 1.05 | 3000 |
| 12000 | 26.46 | 317.1 | 1.03 | 3003 |
| 14000 | 26.40 | 316.3 | 1.03 | 3003 |
| 16000 | 27.96 | 335.0 | 1.09 | 3003 |
| 18000 | 27.18 | 325.6 | 1.06 | 3003 |
| 20000 | 27.57 | 330.3 | 1.07 | 3003 |

### python: edit, 1000 items, 1 live root(s), 20000 steps, every item rebuilt before the first step

Parsed trees before any rebuild: 0.53 MiB of chunks. One dense live set: 0.08 MiB. Peak built bytes: 14.57 MiB, 174.5× dense. 335 µs a step.

| step | built chunks MiB | ÷ dense | built counts MiB | live entries |
|---|---|---|---|---|
| 2000 | 8.26 | 99.0 | 0.33 | 3003 |
| 4000 | 12.75 | 152.7 | 0.50 | 3003 |
| 6000 | 13.27 | 159.0 | 0.52 | 3003 |
| 8000 | 13.98 | 167.5 | 0.55 | 3003 |
| 10000 | 13.98 | 167.5 | 0.55 | 3003 |
| 12000 | 12.75 | 152.7 | 0.50 | 3003 |
| 14000 | 13.59 | 162.9 | 0.54 | 3003 |
| 16000 | 14.44 | 173.0 | 0.57 | 3003 |
| 18000 | 13.59 | 162.9 | 0.54 | 3003 |
| 20000 | 13.85 | 166.0 | 0.55 | 3003 |

### python: keep, 100 items, 1 live root(s), 20000 steps

Parsed trees before any rebuild: 0.09 MiB of chunks. One dense live set: 0.01 MiB. Peak built bytes: 9.56 MiB, 1012.1× dense. 44 µs a step.

| step | built chunks MiB | ÷ dense | built counts MiB | live entries |
|---|---|---|---|---|
| 2000 | 0.99 | 104.3 | 0.05 | 8200 |
| 4000 | 1.97 | 208.3 | 0.10 | 16200 |
| 6000 | 2.88 | 305.3 | 0.14 | 24200 |
| 8000 | 3.87 | 409.2 | 0.18 | 32200 |
| 10000 | 4.78 | 506.2 | 0.22 | 40200 |
| 12000 | 5.77 | 610.2 | 0.27 | 48200 |
| 14000 | 6.68 | 707.2 | 0.31 | 56200 |
| 16000 | 7.66 | 811.2 | 0.36 | 64200 |
| 18000 | 8.58 | 908.2 | 0.40 | 72200 |
| 20000 | 9.56 | 1012.1 | 0.44 | 80200 |

### python: edit, 300 items, 1 live root(s), 20000 steps

Parsed trees before any rebuild: 0.23 MiB of chunks. One dense live set: 0.03 MiB. Peak built bytes: 3.78 MiB, 147.8× dense. 107 µs a step.

| step | built chunks MiB | ÷ dense | built counts MiB | live entries |
|---|---|---|---|---|
| 2000 | 2.61 | 102.0 | 0.11 | 903 |
| 4000 | 3.39 | 132.5 | 0.15 | 903 |
| 6000 | 3.26 | 127.4 | 0.14 | 903 |
| 8000 | 3.39 | 132.5 | 0.15 | 903 |
| 10000 | 3.59 | 140.1 | 0.15 | 903 |
| 12000 | 3.39 | 132.5 | 0.15 | 903 |
| 14000 | 3.20 | 124.9 | 0.14 | 903 |
| 16000 | 3.46 | 135.0 | 0.15 | 903 |
| 18000 | 3.65 | 142.7 | 0.16 | 903 |
| 20000 | 3.46 | 135.0 | 0.15 | 903 |

### python: edit, 3000 items, 1 live root(s), 40000 steps

Parsed trees before any rebuild: 1.61 MiB of chunks. One dense live set: 0.25 MiB. Peak built bytes: 178.17 MiB, 719.4× dense. 1352 µs a step.

| step | built chunks MiB | ÷ dense | built counts MiB | live entries |
|---|---|---|---|---|
| 4000 | 52.00 | 210.0 | 1.99 | 6705 |
| 8000 | 101.83 | 411.2 | 3.88 | 8421 |
| 12000 | 140.03 | 565.4 | 5.33 | 8874 |
| 16000 | 161.79 | 653.3 | 6.16 | 8961 |
| 20000 | 170.44 | 688.2 | 6.49 | 8994 |
| 24000 | 172.97 | 698.4 | 6.58 | 9003 |
| 28000 | 176.09 | 711.0 | 6.70 | 9003 |
| 32000 | 177.19 | 715.5 | 6.74 | 9003 |
| 36000 | 177.52 | 716.8 | 6.76 | 9003 |
| 40000 | 177.00 | 714.7 | 6.74 | 9003 |
