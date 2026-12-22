def outer(limit):
    def within(value):
        return value + total < limit

    total = 0
    return report(within)
