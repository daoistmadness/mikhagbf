const stage = process.argv[2] ?? process.env.ALCHEMY_STAGE;

if (!stage) {
  console.error('Refusing to continue: an explicit non-production stage is required.');
  process.exit(1);
}

if (/^(production|prod)$/i.test(stage.trim())) {
  console.error(`Refusing destructive CI action for protected stage: ${stage}`);
  process.exit(1);
}

console.log(`Safe non-production stage: ${stage}`);
