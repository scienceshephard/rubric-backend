import { query } from "../config/db.js";

const getAllTransactions = async(user) =>{
    const result = await query(
        'SELECT * FROM transaction WHERE user=$1',
        [user]
    )
    return result.rows;
}