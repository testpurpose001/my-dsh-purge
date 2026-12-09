# Inspector's Cordis tree snapshot exceeds its limit

Some Inspector builds prune by payload size, but when writing state they count the topic, timestamps and so on as well. When the tree approaches the byte limit, the write may still exceed the limit even though pruning succeeded.

The host and the renderer each reserve 1 KiB for the record envelope. If the Cordis tree is still rejected because state exceeds the limit, the buffer keeps the previous frame and the next update can still be published. Exceeding the limit for other topics, collector errors, serialization errors and listener exceptions continue to be reported under the host's original semantics. The implementation matches only the post-rollback over-limit branch, and does not wrap the entire publish callback.

The regression test exercises the buffer's methods, covering normal enqueue, retaining the old value after exceeding the limit, withdrawing when there is no old value, exceeding the limit for other topics, and exception propagation. It can be run with `node --test test/inspector-budget.test.mjs`.
