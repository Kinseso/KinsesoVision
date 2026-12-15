export const steps=[
 [["Trace a voice message","Record with a microphone","Process the sound","Play it through a speaker"],["Suis un message vocal","Enregistrer avec un micro","Traiter le son","Écouter sur un haut-parleur"]],
 [["Start at 3 and double twice","3","6","12"],["Pars de 3 et double deux fois","3","6","12"]],
 [["Respond to a suspicious message","Stop before opening links","Check the sender using a trusted route","Report the confirmed scam"],["Réagis à un message suspect","Ne pas ouvrir les liens","Vérifier l’expéditeur par un moyen sûr","Signaler la fraude confirmée"]],
 [["Use a nearest neighbour model","Collect labelled examples","Compare the new weight to each example","Choose the closest label"],["Utilise le modèle du plus proche voisin","Recueillir des exemples étiquetés","Comparer le nouveau poids aux exemples","Choisir l’étiquette la plus proche"]],
 [["Check fairness","Collect fresh examples for each group","Measure each group’s accuracy","Compare the scores"],["Vérifie l’équité","Recueillir de nouveaux cas par groupe","Mesurer le taux de réussite de chaque groupe","Comparer les scores"]],
 [["Make a fact-checked poster","Write a prompt without personal details","Check the draft against reliable sources","Publish the corrected poster"],["Prépare une affiche vérifiée","Écrire une consigne sans données personnelles","Comparer le brouillon à des sources fiables","Publier l’affiche corrigée"]],
 [["Clean duplicate orders","Find repeated order IDs","Confirm which rows are duplicates","Sum the remaining orders"],["Nettoie les commandes en double","Repérer les identifiants répétés","Confirmer les lignes en double","Additionner les commandes restantes"]],
 [["Sort from smallest to largest","2","4","9"],["Classe par ordre croissant","2","4","9"]],
 [["Test a forecast","Train on earlier periods","Predict the next period","Compare with what actually happened"],["Teste une prévision","Utiliser les périodes précédentes","Prédire la période suivante","Comparer au résultat réel"]],
 [["Calculate the rate for eight sign-ups in forty visits","8 ÷ 40","0.2 × 100","20%"],["Calcule le taux de huit inscriptions en quarante visites","8 ÷ 40","0,2 × 100","20 %"]],
 [["Find the average error for −2 and +4","Take absolute values 2 and 4","Add them to get 6","Divide by 2 to get 3"],["Trouve l’erreur moyenne pour −2 et +4","Prendre les valeurs absolues 2 et 4","Additionner pour obtenir 6","Diviser par 2 pour obtenir 3"]],
 [["Calculate recall with 8 found and 2 missed","Count all spam, 8 + 2","Divide 8 by 10","Convert to 80%"],["Calcule le rappel pour 8 détectés et 2 manqués","Compter tous les indésirables, 8 + 2","Diviser 8 par 10","Convertir en 80 %"]]
]
export function completed(quiz:number[],practice:number[]){
 return steps.every((_,j)=>quiz.includes(j)&&practice.includes(j))
}
export function learnerName(s:string){
 return s.normalize("NFC").replace(/[\p{Cc}\p{Cf}]/gu,"").trim().replace(/\s+/gu," ").slice(0,50)
}
