const form = document.querySelector('form');
const done = document.querySelector('.done');

// Persian (۰-۹) and Arabic (٠-٩) digits to ASCII, so numbers typed on any keyboard validate
const asciiDigits = (s) => s.replace(/[۰-۹]/g, (d) => d.charCodeAt(0) - 0x06f0).replace(/[٠-٩]/g, (d) => d.charCodeAt(0) - 0x0660);

// required fields and their checks; a failing one shows the message under it
const rules = {
  name: (v) => v.trim() !== '',
  phone: (v) => /^(0?9\d{9}|989\d{9})$/.test(asciiDigits(v).replace(/\D/g, '')),
  community: (v) => v.trim() !== '',
};

function showError(input, on) {
  const msg = document.getElementById(`${input.id}-error`);
  input.classList.toggle('err', on);
  msg.hidden = !on;
  if (on) {
    input.setAttribute('aria-invalid', 'true');
    input.setAttribute('aria-describedby', msg.id);
  } else {
    input.removeAttribute('aria-invalid');
    input.removeAttribute('aria-describedby');
  }
}

for (const name of Object.keys(rules)) {
  const input = form.elements[name];
  input.addEventListener('input', () => showError(input, false));
}

// single-choice groups: topic chips can be pressed again to clear, the size segment always keeps one
for (const group of form.querySelectorAll('[data-choice]')) {
  const buttons = [...group.querySelectorAll('button')];
  buttons.forEach((button) => {
    button.addEventListener('click', () => {
      const clear = group.hasAttribute('data-toggle') && button.classList.contains('on');
      for (const b of buttons) {
        const on = b === button && !clear;
        b.classList.toggle('on', on);
        b.setAttribute('aria-pressed', String(on));
      }
    });
  });
}

form.addEventListener('submit', (e) => {
  e.preventDefault();
  const invalid = Object.keys(rules)
    .map((name) => form.elements[name])
    .filter((input) => {
      const bad = !rules[input.name](input.value);
      showError(input, bad);
      return bad;
    });
  if (invalid.length) {
    invalid[0].focus();
    return;
  }
  // No backend yet: the request is not sent anywhere. Post the form's fields (plus the pressed
  // topic and size buttons) to the API here, then show the confirmation.
  form.hidden = true;
  done.hidden = false;
});
