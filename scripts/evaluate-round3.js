import process from 'node:process';
process.env.BENCHMARK_MODELS = 'qwen4-35b-a3b';
process.env.BENCHMARK_DIR = 'evaluation/round3-final';
process.env.BENCHMARK_CONCURRENCY = '1';
await import(process.argv.includes('--retry') ? './retry-round3-evaluation.js' : './benchmark-extended.js');
