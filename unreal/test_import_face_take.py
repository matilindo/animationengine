import unittest
from import_face_take import validate_csv


class CSVValidationTests(unittest.TestCase):
    def sample(self):
        header = ','.join(['Timecode', 'BlendShapeCount'] + ['Curve' + str(i) for i in range(61)])
        frames = ['00:00:00:00.000,61,' + ','.join(['0'] * 61), '00:00:00:01.000,61,' + ','.join(['0.5'] * 61)]
        return '\r\n'.join([header] + frames) + '\r\n'

    def test_accepts_uniform_bounded_samples(self):
        self.assertEqual(validate_csv(self.sample()), 2)

    def test_rejects_missing_or_duplicate_columns(self):
        for text in [self.sample().replace(',Curve60', ''), self.sample().replace('Curve60', 'Curve59')]:
            with self.assertRaises(ValueError):
                validate_csv(text)

    def test_rejects_wrong_rate_and_nonfinite_values(self):
        for text in [self.sample().replace(':01.000', ':02.000'), self.sample().replace(',61,', ',52,'),
                     self.sample().replace('0.5', 'nan'), self.sample().replace('0.5', '-1'),
                     self.sample().replace('0.5', 'inf'), self.sample().replace('0.5', '1.1')]:
            with self.assertRaises(ValueError):
                validate_csv(text)

    def test_rejects_placeholder_and_oversized_input(self):
        for text in ['__ANIMATIONENGINE_CSV__', None, 'x' * 3_000_001]:
            with self.assertRaises(ValueError):
                validate_csv(text)


if __name__ == '__main__':
    unittest.main()
