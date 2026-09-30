import { BadRequestException } from '@nestjs/common';
import { ParseAutomaticEventTypePipe } from './parse-event-type.pipe';

describe('ParseAutomaticEventTypePipe', () => {
  const pipe = new ParseAutomaticEventTypePipe();

  it.each(['IDEA_SUBMITTED', 'IDEA_APPROVED', 'IDEA_IMPLEMENTED'])(
    'deve aceitar o tipo automático %s',
    (value) => {
      expect(pipe.transform(value)).toBe(value);
    },
  );

  it.each(['MANUAL_ADJUSTMENT', 'REVERSAL', 'idea_submitted', ''])(
    'deve lançar 400 INVALID_EVENT_TYPE quando o tipo é %p',
    (value) => {
      expect(() => pipe.transform(value)).toThrow(BadRequestException);
      expect(() => pipe.transform(value)).toThrow(
        expect.objectContaining({
          response: expect.objectContaining({ code: 'INVALID_EVENT_TYPE' }),
        }),
      );
    },
  );
});
