
### rust: edit, 1000 items, 1 live root(s), 20000 steps

Parsed trees before any rebuild: 0.26 MiB of chunks. One dense live set: 0.09 MiB. Peak built bytes: 28.22 MiB, 309.2× dense. 443 µs a step.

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

Parsed trees before any rebuild: 0.26 MiB of chunks. One dense live set: 0.09 MiB. Peak built bytes: 14.50 MiB, 158.9× dense. 639 µs a step.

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

Parsed trees before any rebuild: 0.83 MiB of chunks. One dense live set: 0.27 MiB. Peak built bytes: 3.25 MiB, 11.9× dense. 1833 µs a step.

| step | built chunks MiB | ÷ dense | built counts MiB | live entries |
|---|---|---|---|---|
| 4000 | 0.49 | 1.8 | 0.04 | 6705 |
| 8000 | 0.82 | 3.0 | 0.07 | 8421 |
| 12000 | 1.16 | 4.3 | 0.09 | 8874 |
| 16000 | 1.50 | 5.5 | 0.11 | 8961 |
| 20000 | 1.83 | 6.7 | 0.14 | 8994 |
| 24000 | 2.17 | 8.0 | 0.16 | 9003 |
| 28000 | 2.51 | 9.2 | 0.19 | 9003 |
| 32000 | 2.84 | 10.4 | 0.21 | 9003 |
| 36000 | 3.11 | 11.4 | 0.23 | 9003 |
| 40000 | 3.25 | 11.9 | 0.24 | 9003 |

### rust: nested, 1000 items, 1 live root(s), 60000 steps

Parsed trees before any rebuild: 0.98 MiB of chunks. One dense live set: 0.50 MiB. Peak built bytes: 116.45 MiB, 232.1× dense. 699 µs a step.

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

Parsed trees before any rebuild: 2.89 MiB of chunks. One dense live set: 1.51 MiB. Peak built bytes: 20.54 MiB, 13.6× dense. 1208 µs a step.

| step | built chunks MiB | ÷ dense | built counts MiB | live entries |
|---|---|---|---|---|
| 12000 | 2.58 | 1.7 | 0.19 | 40482 |
| 24000 | 4.66 | 3.1 | 0.34 | 49230 |
| 36000 | 6.68 | 4.4 | 0.49 | 52188 |
| 48000 | 8.70 | 5.8 | 0.63 | 53304 |
| 60000 | 10.65 | 7.1 | 0.77 | 53742 |
| 72000 | 12.67 | 8.4 | 0.91 | 53925 |
| 84000 | 14.62 | 9.7 | 1.05 | 53967 |
| 96000 | 16.57 | 11.0 | 1.19 | 53991 |
| 108000 | 18.53 | 12.3 | 1.33 | 54000 |
| 120000 | 20.54 | 13.6 | 1.47 | 54003 |
