/**
 * Todo teste (unitário e E2E) precisa de ao menos um expect: evita testes que
 * só verificam "não lança" ou que terminam sem checar nada.
 */
beforeEach(() => {
  expect.hasAssertions();
});
