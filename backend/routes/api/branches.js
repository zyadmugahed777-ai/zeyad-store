const router = require('express').Router();
const { getRepositories } = require('../../repositories');

router.get('/', (req, res, next) => {
  try {
    const { branches: branchRepo } = getRepositories();
    const branches = branchRepo.findAll({ is_active: 1 });
    res.json({ success: true, data: branches });
  } catch (error) {
    next(error);
  }
});

module.exports = router;