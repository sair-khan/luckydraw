'use strict';

const { validationResult } = require('express-validator');
const ApiError = require('../utils/ApiError');

/** Run after express-validator chains; turns the first failure into a 400. */
module.exports = (req, _res, next) => {
  const result = validationResult(req);
  if (result.isEmpty()) return next();
  const errors = result.array();
  return next(new ApiError(400, errors[0].msg, errors.map((e) => e.msg)));
};
