'use strict';
const dependency = require('./reset-dependency.cjs');

module.exports = function consumer() {
  return dependency();
};
