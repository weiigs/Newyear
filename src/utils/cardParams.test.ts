import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildCardShareUrl,
  isRecipientMode,
  parseCardParams,
  sanitizeMessage,
  sanitizeName,
} from './cardParams';

test('sanitizeName trims whitespace, removes unsafe angle brackets, and caps length', () => {
  assert.equal(sanitizeName('  Alex   K.  '), 'Alex K.');
  assert.equal(sanitizeName('<script>Bob</script>'), 'script Bob /script');
  assert.equal(sanitizeName('A'.repeat(60)).length, 28);
  assert.equal(sanitizeName(null), '');
});

test('sanitizeMessage preserves newlines cleanly and enforces 160 char limit', () => {
  assert.equal(
    sanitizeMessage('  Wishing you a bright 2027!\n\n\nStay curious.  '),
    'Wishing you a bright 2027!\n\nStay curious.'
  );
  assert.equal(sanitizeMessage('x'.repeat(220)).length, 160);
  assert.equal(sanitizeMessage(undefined), '');
});

test('parseCardParams and isRecipientMode distinguish creator view from recipient card', () => {
  const creator = parseCardParams('');
  assert.equal(isRecipientMode(creator), false);

  const autostartCreator = parseCardParams('?autostart=1');
  assert.equal(isRecipientMode(autostartCreator), false);

  const recipient = parseCardParams('?card=1&to=Maya&msg=Happy%202027!&from=Alex');
  assert.equal(recipient.to, 'Maya');
  assert.equal(recipient.msg, 'Happy 2027!');
  assert.equal(recipient.from, 'Alex');
  assert.equal(recipient.card, true);
  assert.equal(isRecipientMode(recipient), true);
});

test('buildCardShareUrl always includes card=1 and encodes wish message cleanly', () => {
  const share = buildCardShareUrl(
    'https://example.com/card/?autostart=1&to=Old',
    '  Elena ',
    'Sam',
    'May 2027 bring bold ideas!'
  );
  assert.equal(
    share,
    'https://example.com/card/?card=1&to=Elena&msg=May+2027+bring+bold+ideas%21&from=Sam'
  );

  const minimal = buildCardShareUrl('https://example.com/card/', '', '', '');
  assert.equal(minimal, 'https://example.com/card/?card=1');
});
