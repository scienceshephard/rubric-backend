import { query } from "../config/db";

const getAllTransactions = async(user) =>{
    const result = await query(
        'SELECT * FROM transaction WHERE user=$1'
    )
}