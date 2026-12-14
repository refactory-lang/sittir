
### rust: edit, 1000 items, 1 live root(s), 20000 steps

Parsed trees before any rebuild: 0.26 MiB of chunks. One dense live set: 0.09 MiB. Peak built bytes: 28.22 MiB, 309.2× dense. 345 µs a step.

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

Parsed trees before any rebuild: 0.26 MiB of chunks. One dense live set: 0.09 MiB. Peak built bytes: 14.50 MiB, 158.9× dense. 333 µs a step.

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

Parsed trees before any rebuild: 0.83 MiB of chunks. One dense live set: 0.27 MiB. Peak built bytes: 178.17 MiB, 657.4× dense. 1179 µs a step.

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

Parsed trees before any rebuild: 0.98 MiB of chunks. One dense live set: 0.50 MiB. Peak built bytes: 116.45 MiB, 232.1× dense. 373 µs a step.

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

Parsed trees before any rebuild: 2.89 MiB of chunks. One dense live set: 1.50 MiB. Peak built bytes: 712.65 MiB, 473.9× dense. 1280 µs a step.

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
