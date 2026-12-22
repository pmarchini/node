// The message is lost if the worker reads it before this file listens for it.
import { once } from 'node:events';
import { test } from 'node:test';

const [name] = await once(process, 'message');

test(name, () => {});
