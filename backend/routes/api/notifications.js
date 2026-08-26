const router = require('express').Router();
const { getRepositories } = require('../../repositories');
const { parsePagination, paginationInfo } = require('../../utils/helpers');

// Live polling endpoint for fast badge updates
router.get('/poll', (req, res, next) => {
  try {
    const { notifications: notifRepo } = getRepositories();
    const since = req.query.since || null;
    const unreadCount = notifRepo.getUnreadCount();
    const latest = notifRepo.getRecent(5, since);

    res.json({
      success: true,
      unreadCount,
      latest,
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    next(error);
  }
});

router.get('/', (req, res, next) => {
  try {
    const { notifications: notifRepo } = getRepositories();
    const { page, limit, offset } = parsePagination(req.query);
    
    const totalItems = notifRepo.count({});
    const notifications = notifRepo.findAll({}, limit, offset);
    const unreadCount = notifRepo.getUnreadCount();

    res.json({ 
      success: true, 
      data: notifications,
      unreadCount,
      pagination: paginationInfo(page, limit, totalItems)
    });
  } catch (error) {
    next(error);
  }
});

router.put('/:id/read', (req, res, next) => {
  try {
    const { notifications: notifRepo } = getRepositories();
    notifRepo.markAsRead(req.params.id);
    res.json({ success: true });
  } catch (error) {
    next(error);
  }
});

module.exports = router;