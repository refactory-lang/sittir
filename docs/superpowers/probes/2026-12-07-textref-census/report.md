### Corpora

| grammar corpus | sources | source bytes | with parse errors |
|---|---|---|---|
| python paired | 116 | 11,765 | 2 |
| regex paired | 37 | 703 | 0 |
| rust paired | 149 | 14,652 | 0 |
| scm paired | 19 | 2,380 | 0 |
| typescript paired | 119 | 13,428 | 1 |
| typescript matter.js@2078d664 | 2,415 | 17,597,204 | 3 |

### Word storage, by holder

| grammar corpus | chunks | capacity words | written words | unused | records | side records | list runs | link records | read sides |
|---|---|---|---|---|---|---|---|---|---|
| python paired | 116 | 1,900,544 | 68,819 | 96.4% | 16,331 (23.7%) | 48,019 (69.8%) | 3,460 (5.0%) | 0 | 782 |
| regex paired | 37 | 606,208 | 7,601 | 98.7% | 1,703 (22.4%) | 5,328 (70.1%) | 348 (4.6%) | 0 | 222 |
| rust paired | 149 | 2,441,216 | 56,532 | 97.7% | 14,342 (25.4%) | 39,210 (69.4%) | 1,845 (3.3%) | 0 | 1,009 |
| scm paired | 19 | 311,296 | 7,724 | 97.5% | 1,849 (23.9%) | 5,340 (69.1%) | 373 (4.8%) | 0 | 144 |
| typescript paired | 119 | 1,949,696 | 40,959 | 97.9% | 10,247 (25.0%) | 28,357 (69.2%) | 1,509 (3.7%) | 0 | 789 |
| typescript matter.js@2078d664 | 3,009 | 49,299,456 | 16,697,898 | 66.1% | 3,904,276 (23.4%) | 11,723,724 (70.2%) | 903,947 (5.4%) | 0 | 70,698 |

### Side-record words, by field

| grammar corpus | side records | words each | run | at | node | flags | source | parent | delimiter | depth | slots |
|---|---|---|---|---|---|---|---|---|---|---|---|
| python paired | 4,271 | 11.24 | 36.0% | 26.7% | 8.9% | 8.9% | 8.9% | 8.7% | 1.6% | 0.3% | – |
| regex paired | 454 | 11.74 | 41.0% | 25.6% | 8.5% | 8.5% | 8.5% | 7.8% | – | – | – |
| rust paired | 3,478 | 11.27 | 37.6% | 26.6% | 8.9% | 8.9% | 8.9% | 8.5% | 0.7% | – | – |
| scm paired | 453 | 11.79 | 41.0% | 25.4% | 8.5% | 8.5% | 8.5% | 8.1% | – | – | – |
| typescript paired | 2,442 | 11.61 | 39.1% | 25.8% | 8.7% | 8.6% | 8.6% | 8.2% | 0.7% | – | 0.2% |
| typescript matter.js@2078d664 | 947,384 | 12.37 | 43.3% | 24.2% | 8.1% | 8.1% | 8.1% | 8.1% | 0.2% | – | 0.0% |

### Navigation runs

| grammar corpus | run words | of written | record entries | slot rows | trivia rows | unnamed rows | row words |
|---|---|---|---|---|---|---|---|
| python paired | 17,304 | 25.1% | 4,155 (8,310 words) | 1,287 | 9 | 6 | 5,236 |
| regex paired | 2,186 | 28.8% | 417 (834 words) | 220 | 0 | 18 | 953 |
| rust paired | 14,729 | 26.1% | 3,329 (6,658 words) | 1,276 | 2 | 0 | 5,124 |
| scm paired | 2,188 | 28.3% | 434 (868 words) | 221 | 0 | 0 | 884 |
| typescript paired | 11,093 | 27.1% | 2,323 (4,646 words) | 1,060 | 1 | 1 | 4,286 |
| typescript matter.js@2078d664 | 5,071,902 | 30.4% | 944,969 (1,889,938 words) | 573,669 | 6 | 94 | 2,309,980 |

### Facts of slot rows

| grammar corpus | rows | extra | missing | holds_error | error_kind | aliased | field | named | abuts_next | inner | zero_width |
|---|---|---|---|---|---|---|---|---|---|---|---|
| python paired | 1,287 | 0 | 0 | 0 | 0 | 27 (2.1%) | 1,145 (89.0%) | 1,287 (100.0%) | 8 (0.6%) | 4 (0.3%) | 0 |
| regex paired | 220 | 0 | 0 | 0 | 0 | 1 (0.5%) | 67 (30.5%) | 220 (100.0%) | 0 | 18 (8.2%) | 0 |
| rust paired | 1,276 | 0 | 0 | 0 | 0 | 12 (0.9%) | 1,150 (90.1%) | 1,276 (100.0%) | 4 (0.3%) | 1 (0.1%) | 1 (0.1%) |
| scm paired | 221 | 0 | 0 | 0 | 0 | 0 | 186 (84.2%) | 221 (100.0%) | 0 | 0 | 0 |
| typescript paired | 1,060 | 0 | 0 | 0 | 0 | 38 (3.6%) | 980 (92.5%) | 1,060 (100.0%) | 0 | 0 | 0 |
| typescript matter.js@2078d664 | 573,669 | 0 | 1 (0.0%) | 1 (0.0%) | 0 | 14,901 (2.6%) | 562,958 (98.1%) | 573,669 (100.0%) | 1 (0.0%) | 0 | 1 (0.0%) |

### Facts of trivia rows

| grammar corpus | rows | extra | missing | holds_error | error_kind | aliased | field | named | abuts_next | inner | zero_width |
|---|---|---|---|---|---|---|---|---|---|---|---|
| python paired | 9 | 0 | 0 | 0 | 0 | 1 (11.1%) | 0 | 2 (22.2%) | 0 | 0 | 0 |
| regex paired | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| rust paired | 2 | 0 | 0 | 0 | 0 | 0 | 0 | 2 (100.0%) | 0 | 0 | 0 |
| scm paired | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| typescript paired | 1 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| typescript matter.js@2078d664 | 6 | 0 | 0 | 0 | 0 | 3 (50.0%) | 0 | 3 (50.0%) | 0 | 0 | 0 |

### Facts of unnamed rows

| grammar corpus | rows | extra | missing | holds_error | error_kind | aliased | field | named | abuts_next | inner | zero_width |
|---|---|---|---|---|---|---|---|---|---|---|---|
| python paired | 6 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| regex paired | 18 | 0 | 0 | 0 | 0 | 0 | 0 | 18 (100.0%) | 0 | 0 | 0 |
| rust paired | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| scm paired | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| typescript paired | 1 | 0 | 0 | 0 | 0 | 0 | 0 | 1 (100.0%) | 0 | 0 | 0 |
| typescript matter.js@2078d664 | 94 | 0 | 0 | 0 | 0 | 0 | 94 (100.0%) | 94 (100.0%) | 0 | 0 | 0 |

### Cells

| grammar corpus | leaf | captured text | child (composite) | unit | unit with no row | absent | list cells | list items |
|---|---|---|---|---|---|---|---|---|
| python paired | 1,287 | 606 | 4,096 | 178 | 178 | 957 | 1,418 | 2,057 |
| regex paired | 220 | 16 | 417 | 45 | 45 | 226 | 76 | 273 |
| rust paired | 1,276 | 224 | 3,286 | 290 | 290 | 1,812 | 954 | 1,192 |
| scm paired | 221 | 7 | 431 | 30 | 30 | 91 | 312 | 234 |
| typescript paired | 1,060 | 14 | 2,314 | 824 | 824 | 976 | 811 | 938 |
| typescript matter.js@2078d664 | 573,669 | 77,388 | 926,545 | 218,009 | 218,009 | 262,736 | 355,353 | 577,584 |

### Leaf span lengths, in bytes

| grammar corpus | cells | 0 | 1 | 2-3 | 4-7 | 8-15 | 16-31 | 32-63 | 64-255 | 256-4095 | 4096+ |
|---|---|---|---|---|---|---|---|---|---|---|---|
| python paired | 1,287 | – | 60.6% | 12.5% | 17.8% | 6.9% | 1.7% | 0.5% | – | – | – |
| regex paired | 220 | – | 79.5% | 6.4% | 10.9% | 2.7% | 0.5% | – | – | – | – |
| rust paired | 1,276 | 0.1% | 46.3% | 16.0% | 24.2% | 10.0% | 2.4% | 0.8% | 0.2% | – | – |
| scm paired | 221 | – | 14.0% | 5.9% | 49.3% | 27.6% | 3.2% | – | – | – | – |
| typescript paired | 1,060 | – | 49.6% | 17.6% | 21.5% | 10.4% | 0.8% | – | – | – | – |
| typescript matter.js@2078d664 | 573,669 | 0.0% | 7.4% | 7.6% | 37.5% | 31.4% | 9.6% | 2.3% | 4.2% | 0.0% | – |

### Captured-text lengths, in bytes

| grammar corpus | cells | 0 | 1 | 2-3 | 4-7 | 8-15 | 16-31 | 32-63 | 64-255 | 256-4095 | 4096+ |
|---|---|---|---|---|---|---|---|---|---|---|---|
| python paired | 606 | 22.4% | 58.9% | 11.2% | 2.6% | 1.7% | 2.0% | 1.0% | 0.2% | – | – |
| regex paired | 16 | – | 100.0% | – | – | – | – | – | – | – | – |
| rust paired | 224 | 0.4% | 66.5% | 24.6% | 7.6% | – | 0.4% | 0.4% | – | – | – |
| scm paired | 7 | – | 57.1% | – | 14.3% | 14.3% | 14.3% | – | – | – | – |
| typescript paired | 14 | – | 35.7% | 7.1% | – | 7.1% | 14.3% | 21.4% | 14.3% | – | – |
| typescript matter.js@2078d664 | 77,388 | 0.1% | 32.6% | 31.5% | 3.0% | 8.3% | 3.0% | 5.8% | 12.4% | 3.2% | 0.0% |

### Source geometry

| grammar corpus | largest span end | longest captured text | largest row | largest child address |
|---|---|---|---|---|
| python paired | 543 | 95 | 34 | 35,045 |
| regex paired | 71 | 1 | 54 | 33,287 |
| rust paired | 502 | 39 | 18 | 35,664 |
| scm paired | 1,009 | 17 | 10 | 36,284 |
| typescript paired | 880 | 74 | 16 | 34,510 |
| typescript matter.js@2078d664 | 2,779,067 | 12,836 | 514 | 2,079,758 |

### Leaf kinds by slot (observed)

| grammar corpus | slots holding leaves | one kind | several kinds | leaf cells in one-kind slots |
|---|---|---|---|---|
| python paired | 106 | 84 | 22 | 748 (58.1%) |
| regex paired | 18 | 13 | 5 | 34 (15.5%) |
| rust paired | 146 | 141 | 5 | 1,209 (94.7%) |
| scm paired | 10 | 10 | 0 | 221 (100.0%) |
| typescript paired | 124 | 118 | 6 | 1,023 (96.5%) |
| typescript matter.js@2078d664 | 145 | 125 | 20 | 360,947 (62.9%) |

### Parsed and built record layouts

| grammar corpus | agree: kinds / records | placement: kinds / records | width: kinds / records | two-word text cell: kinds / records | no shape: kinds / records |
|---|---|---|---|---|---|
| python paired | 168 / 3,870 | 0 / 0 | 0 / 0 | 22 / 387 | 0 / 14 |
| regex paired | 42 / 438 | 0 / 0 | 0 / 0 | 1 / 16 | 0 / 0 |
| rust paired | 231 / 3,280 | 0 / 0 | 0 / 0 | 17 / 198 | 0 / 0 |
| scm paired | 24 / 446 | 0 / 0 | 0 / 0 | 2 / 7 | 0 / 0 |
| typescript paired | 232 / 2,426 | 0 / 0 | 0 / 0 | 16 / 14 | 0 / 2 |
| typescript matter.js@2078d664 | 232 / 893,083 | 0 / 0 | 0 / 0 | 16 / 54,153 | 0 / 148 |

