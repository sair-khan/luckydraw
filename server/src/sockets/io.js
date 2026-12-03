'use strict';

/** Holds the Socket.io instance so services can emit without circular imports. */
let io = null;

module.exports = {
  setIO(instance) {
    io = instance;
  },
  getIO() {
    return io;
  },
};
