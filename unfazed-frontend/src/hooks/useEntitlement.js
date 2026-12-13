import {useState} from 'react';
export default function useEntitlement(){const [upgradeRequired,setUpgradeRequired]=useState(false);return {upgradeRequired,setUpgradeRequired,canAccess:()=>true};}
