import { query } from '../config/database.js';

export const getProfile = async (req, res) => {
  const userId = req.user.id;

  try {
    const result = await query(
      `SELECT 
        bp.*,
        u.email,
        u.full_name as user_full_name,
        u.avatar_url as user_avatar
       FROM business_profiles bp
       JOIN users u ON bp.user_id = u.id
       WHERE bp.user_id = $1 AND u.deleted_at IS NULL`,
      [userId]
    );

    if (result.rows.length === 0) {
      return res.json({ 
        profile: null, 
        message: 'No business profile found' 
      });
    }

    res.json({ profile: result.rows[0] });
  } catch (error) {
    console.error('Get profile error:', error);
    res.status(500).json({ error: 'Failed to fetch profile' });
  }
};

export const updateProfile = async (req, res) => {
  const userId = req.user.id;
  const updates = req.body;

  try {
    // Check if profile exists
    const existingResult = await query(
      'SELECT id FROM business_profiles WHERE user_id = $1',
      [userId]
    );

    let result;

    if (existingResult.rows.length === 0) {
      // Create new profile
      const fields = ['user_id', 'name', 'type', 'vat_registered', 'vat_number', 
                     'fiscal_year_start', 'currency', 'address', 'phone'];
      const values = [userId];
      const paramPlaceholders = ['$1'];
      let paramCount = 1;

      fields.forEach(field => {
        if (updates[field.replace(/_([a-z])/g, (g) => g[1].toUpperCase())] !== undefined) {
          const camelCaseField = field.replace(/_([a-z])/g, (g) => g[1].toUpperCase());
          paramCount++;
          values.push(updates[camelCaseField]);
          paramPlaceholders.push(`$${paramCount}`);
        } else {
          paramCount++;
          paramPlaceholders.push('DEFAULT');
        }
      });

      const sql = `
        INSERT INTO business_profiles (${fields.join(', ')})
        VALUES (${paramPlaceholders.join(', ')})
        RETURNING *
      `;

      result = await query(sql, values);
    } else {
      // Update existing profile
      const updateFields = [];
      const values = [];
      let paramCount = 1;

      Object.keys(updates).forEach(key => {
        const dbField = key.replace(/([A-Z])/g, '_$1').toLowerCase();
        if (['name', 'type', 'vat_registered', 'vat_number', 
             'fiscal_year_start', 'currency', 'address', 'phone'].includes(dbField)) {
          updateFields.push(`${dbField} = $${paramCount}`);
          values.push(updates[key]);
          paramCount++;
        }
      });

      if (updateFields.length === 0) {
        return res.status(400).json({ error: 'No valid fields to update' });
      }

      // Add updated_at
      updateFields.push('updated_at = NOW()');

      // Add WHERE clause
      values.push(userId);
      paramCount++;

      const sql = `
        UPDATE business_profiles 
        SET ${updateFields.join(', ')}
        WHERE user_id = $${paramCount}
        RETURNING *
      `;

      result = await query(sql, values);
    }

    res.json({ profile: result.rows[0] });
  } catch (error) {
    console.error('Update profile error:', error);
    res.status(500).json({ error: 'Failed to update profile' });
  }
};

export const createProfile = async (req, res) => {
  // Same as updateProfile but ensures it doesn't exist
  const userId = req.user.id;

  try {
    // Check if already exists
    const existingResult = await query(
      'SELECT id FROM business_profiles WHERE user_id = $1',
      [userId]
    );

    if (existingResult.rows.length > 0) {
      return res.status(400).json({ error: 'Profile already exists' });
    }

    // Use updateProfile logic for creation
    return updateProfile(req, res);
  } catch (error) {
    console.error('Create profile error:', error);
    res.status(500).json({ error: 'Failed to create profile' });
  }
};