export const getPreviousMonthYear = (m: string, y: string) => {
  const monthsList = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const index = monthsList.indexOf(m);
  if (index === -1 || !y) return null;
  
  let prevMonthIndex = index - 1;
  let prevYear = parseInt(y, 10);
  
  if (prevMonthIndex < 0) {
    prevMonthIndex = 11;
    prevYear -= 1;
  }
  
  return {
    month: monthsList[prevMonthIndex],
    year: prevYear.toString()
  };
};
