
### rust: edit, 1000 items, 1 live root(s), 20000 steps

Parsed trees before any rebuild: 0.26 MiB of chunks. One dense live set: 0.09 MiB. Peak built bytes: 1.42 MiB, 15.5× dense. 333 µs a step.

| step | built chunks MiB | ÷ dense | built counts MiB | live entries |
|---|---|---|---|---|
| 2000 | 0.28 | 3.0 | 0.03 | 2595 |
| 4000 | 0.41 | 4.5 | 0.03 | 2958 |
| 6000 | 0.61 | 6.7 | 0.05 | 2994 |
| 8000 | 0.75 | 8.1 | 0.06 | 3000 |
| 10000 | 0.88 | 9.6 | 0.07 | 3000 |
| 12000 | 1.08 | 11.8 | 0.08 | 3003 |
| 14000 | 1.15 | 12.5 | 0.09 | 3003 |
| 16000 | 1.28 | 14.0 | 0.10 | 3003 |
| 18000 | 1.28 | 14.0 | 0.10 | 3003 |
| 20000 | 1.42 | 15.5 | 0.11 | 3003 |

### rust: edit, 1000 items, 1 live root(s), 20000 steps, every item rebuilt before the first step

Parsed trees before any rebuild: 0.26 MiB of chunks. One dense live set: 0.09 MiB. Peak built bytes: 0.88 MiB, 9.6× dense. 304 µs a step.

| step | built chunks MiB | ÷ dense | built counts MiB | live entries |
|---|---|---|---|---|
| 2000 | 0.27 | 3.0 | 0.02 | 3003 |
| 4000 | 0.48 | 5.2 | 0.04 | 3003 |
| 6000 | 0.61 | 6.7 | 0.05 | 3003 |
| 8000 | 0.81 | 8.9 | 0.06 | 3003 |
| 10000 | 0.88 | 9.6 | 0.07 | 3003 |
| 12000 | 0.75 | 8.1 | 0.06 | 3003 |
| 14000 | 0.68 | 7.4 | 0.05 | 3003 |
| 16000 | 0.75 | 8.1 | 0.06 | 3003 |
| 18000 | 0.75 | 8.1 | 0.06 | 3003 |
| 20000 | 0.81 | 8.9 | 0.06 | 3003 |

### rust: edit, 3000 items, 1 live root(s), 40000 steps

Parsed trees before any rebuild: 0.83 MiB of chunks. One dense live set: 0.27 MiB. Peak built bytes: 3.25 MiB, 11.9× dense. 885 µs a step.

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

Parsed trees before any rebuild: 0.98 MiB of chunks. One dense live set: 0.50 MiB. Peak built bytes: 8.89 MiB, 17.7× dense. 373 µs a step.

| step | built chunks MiB | ÷ dense | built counts MiB | live entries |
|---|---|---|---|---|
| 6000 | 1.22 | 2.4 | 0.09 | 15342 |
| 12000 | 2.23 | 4.4 | 0.17 | 17448 |
| 18000 | 3.24 | 6.4 | 0.24 | 17877 |
| 24000 | 4.25 | 8.5 | 0.31 | 17976 |
| 30000 | 5.26 | 10.5 | 0.38 | 18000 |
| 36000 | 6.20 | 12.3 | 0.45 | 18003 |
| 42000 | 7.21 | 14.3 | 0.52 | 18003 |
| 48000 | 7.95 | 15.8 | 0.57 | 18003 |
| 54000 | 8.76 | 17.4 | 0.63 | 18003 |
| 60000 | 8.89 | 17.7 | 0.64 | 18003 |

### rust: nested, 3000 items, 1 live root(s), 120000 steps

Parsed trees before any rebuild: 2.89 MiB of chunks. One dense live set: 1.51 MiB. Peak built bytes: 20.54 MiB, 13.6× dense. 966 µs a step.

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
