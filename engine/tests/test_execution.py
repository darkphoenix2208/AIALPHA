import unittest

from engine.execution import turnover_costs


class ExecutionTest(unittest.TestCase):
    def test_charges_entry_and_exit_but_not_holding(self):
        self.assertEqual(turnover_costs([0, 1, 1, 0], 25), [0, 0.0025, 0, 0.0025])

    def test_initial_position_assumes_starting_flat(self):
        self.assertEqual(turnover_costs([1], 10), [0.001])

    def test_rejects_invalid_costs(self):
        for cost in (-1, float("nan"), float("inf"), 10_001):
            with self.subTest(cost=cost), self.assertRaises(ValueError):
                turnover_costs([0], cost)
