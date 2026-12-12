
### rust: edit, 1000 items, 1 live root(s), 20000 steps

Parsed trees before any rebuild: 0.38 MiB of chunks. One dense live set: 0.09 MiB. Peak built bytes: 28.22 MiB, 309.2× dense. 394 µs a step.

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

Parsed trees before any rebuild: 0.38 MiB of chunks. One dense live set: 0.09 MiB. Peak built bytes: 14.50 MiB, 158.9× dense. 367 µs a step.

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

### rust: edit, 3000 items, 1 live root(s), 40000 steps

Parsed trees before any rebuild: 1.00 MiB of chunks. One dense live set: 0.27 MiB. Peak built bytes: 178.17 MiB, 657.4× dense. 1355 µs a step.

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

### rust: nested, 1000 items, 1 live root(s), 60000 steps

Parsed trees before any rebuild: 1.22 MiB of chunks. One dense live set: 0.50 MiB. Peak built bytes: 116.45 MiB, 232.1× dense. 436 µs a step.

| step | built chunks MiB | ÷ dense | built counts MiB | live entries |
|---|---|---|---|---|
| 6000 | 26.10 | 52.0 | 1.04 | 15342 |
| 12000 | 52.12 | 103.9 | 2.06 | 17448 |
| 18000 | 77.49 | 154.4 | 3.05 | 17877 |
| 24000 | 97.39 | 194.1 | 3.83 | 17976 |
| 30000 | 108.00 | 215.2 | 4.25 | 18000 |
| 36000 | 110.86 | 220.9 | 4.36 | 18003 |
| 42000 | 113.79 | 226.8 | 4.48 | 18003 |
| 48000 | 114.89 | 229.0 | 4.52 | 18003 |
| 54000 | 115.67 | 230.5 | 4.55 | 18003 |
| 60000 | 113.98 | 227.2 | 4.48 | 18003 |

### rust: nested, 3000 items, 1 live root(s), 120000 steps

Parsed trees before any rebuild: 3.66 MiB of chunks. One dense live set: 1.50 MiB. Peak built bytes: 712.65 MiB, 473.9× dense. 3649 µs a step.

| step | built chunks MiB | ÷ dense | built counts MiB | live entries |
|---|---|---|---|---|
| 12000 | 156.00 | 103.7 | 5.99 | 40482 |
| 24000 | 310.47 | 206.5 | 11.90 | 49230 |
| 36000 | 453.56 | 301.6 | 17.36 | 52188 |
| 48000 | 564.36 | 375.3 | 21.60 | 53304 |
| 60000 | 632.39 | 420.5 | 24.20 | 53742 |
| 72000 | 675.35 | 449.1 | 25.84 | 53925 |
| 84000 | 697.05 | 463.5 | 26.67 | 53967 |
| 96000 | 704.59 | 468.5 | 26.95 | 53991 |
| 108000 | 706.80 | 470.0 | 27.04 | 54000 |
| 120000 | 708.29 | 471.0 | 27.10 | 54003 |

### python: edit, 1000 items, 1 live root(s), 20000 steps

Parsed trees before any rebuild: 0.53 MiB of chunks. One dense live set: 0.08 MiB. Peak built bytes: 28.02 MiB, 335.7× dense. 904 µs a step.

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

Parsed trees before any rebuild: 0.53 MiB of chunks. One dense live set: 0.08 MiB. Peak built bytes: 14.57 MiB, 174.5× dense. 992 µs a step.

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

### python: edit, 3000 items, 1 live root(s), 40000 steps

Parsed trees before any rebuild: 1.61 MiB of chunks. One dense live set: 0.25 MiB. Peak built bytes: 178.17 MiB, 719.4× dense. 3616 µs a step.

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

### python: nested, 1000 items, 1 live root(s), 60000 steps

Parsed trees before any rebuild: 2.08 MiB of chunks. One dense live set: 0.49 MiB. Peak built bytes: 116.48 MiB, 236.8× dense. 485 µs a step.

| step | built chunks MiB | ÷ dense | built counts MiB | live entries |
|---|---|---|---|---|
| 6000 | 26.10 | 53.1 | 1.05 | 17338 |
| 12000 | 52.13 | 106.0 | 2.07 | 19448 |
| 18000 | 77.51 | 157.5 | 3.07 | 19877 |
| 24000 | 97.42 | 198.0 | 3.86 | 19976 |
| 30000 | 108.02 | 219.6 | 4.27 | 20000 |
| 36000 | 110.88 | 225.4 | 4.39 | 20003 |
| 42000 | 113.81 | 231.3 | 4.50 | 20003 |
| 48000 | 114.92 | 233.6 | 4.55 | 20003 |
| 54000 | 115.70 | 235.2 | 4.58 | 20003 |
| 60000 | 114.01 | 231.7 | 4.51 | 20003 |

### python: nested, 3000 items, 1 live root(s), 120000 steps

Parsed trees before any rebuild: 6.09 MiB of chunks. One dense live set: 1.47 MiB. Peak built bytes: 712.70 MiB, 483.4× dense. 2788 µs a step.

| step | built chunks MiB | ÷ dense | built counts MiB | live entries |
|---|---|---|---|---|
| 12000 | 156.01 | 105.8 | 6.00 | 46376 |
| 24000 | 310.49 | 210.6 | 11.92 | 55230 |
| 36000 | 453.60 | 307.6 | 17.40 | 58188 |
| 48000 | 564.40 | 382.8 | 21.64 | 59304 |
| 60000 | 632.44 | 428.9 | 24.25 | 59742 |
| 72000 | 675.40 | 458.1 | 25.89 | 59925 |
| 84000 | 697.11 | 472.8 | 26.72 | 59967 |
| 96000 | 704.64 | 477.9 | 27.01 | 59991 |
| 108000 | 706.85 | 479.4 | 27.09 | 60000 |
| 120000 | 708.35 | 480.4 | 27.15 | 60003 |
