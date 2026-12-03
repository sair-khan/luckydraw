'use strict';

const ActivityLog = require('../models/ActivityLog');

/**
 * Record an admin action. Never throws: a failed audit write must not break the real action.
 * logActivity(req, 'order.approve', 'order', order._id, 'Approved ORD-123')
 */
async function logActivity(req, action, entity, entityId, summary) {
  try {
    await ActivityLog.create({
      actor: req.user ? req.user._id : undefined,
      actorName: req.user ? `${req.user.name} <${req.user.email}>` : 'system',
      action,
      entity,
      entityId: entityId ? String(entityId) : undefined,
      summary,
      ip: req.ip,
    });
  } catch (err) {
    console.error('[activity] could not write audit log:', err.message);
  }
}

module.exports = { logActivity };
