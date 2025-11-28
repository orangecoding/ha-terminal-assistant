import { expect } from 'chai';

// Enable spinner for this test file before importing the module so we can
// verify the active/inactive state transitions deterministically.
process.env.SPINNER = '1';
const mod = await import('../index.js');
const { generateMessageId, createSpinner } = mod;

describe('index.js helpers', () => {
  it('generateMessageId should increment monotonically', () => {
    const id1 = generateMessageId();
    const id2 = generateMessageId();
    const id3 = generateMessageId();
    expect(id2).to.equal(id1 + 1);
    expect(id3).to.equal(id2 + 1);
  });

  it('createSpinner should toggle active state on start/stop/fail without throwing', (done) => {
    const spinner = createSpinner();
    // Start spinner
    spinner.start('Testing…');
    expect(spinner.isActive()).to.equal(true);

    // Update should not throw
    spinner.update('Tick');

    // Stop spinner and ensure inactive
    spinner.stop('Done');
    expect(spinner.isActive()).to.equal(false);

    // Start again and fail
    spinner.start('Again…');
    expect(spinner.isActive()).to.equal(true);
    spinner.fail('Boom');
    expect(spinner.isActive()).to.equal(false);

    // Give a short delay to allow any timers to clear
    setTimeout(done, 10);
  });
});
